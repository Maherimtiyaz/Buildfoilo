/**
 * Buildfolio relational schema (PostgreSQL, Drizzle ORM).
 *
 * Conventions:
 * - Every user-owned table carries `user_id` (directly or through its parent)
 *   with ON DELETE CASCADE, so deleting an account removes all of its data.
 * - JSON columns hold validated documents (see `src/schemas`). They are never
 *   rendered as raw HTML.
 * - GitHub access tokens are only stored encrypted (AES-256-GCM).
 */
import { relations, sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  bigint,
  real,
  date,
} from "drizzle-orm/pg-core";
import type {
  CaseStudy,
  AnalysisEvidence,
  ProjectContent,
  PortfolioSectionContent,
  ReleaseNoteContent,
  Screenshot,
  SocialLinks,
} from "@/schemas";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const jobStatus = pgEnum("job_status", [
  "pending",
  "processing",
  "completed",
  "failed",
  "cancelled",
]);

export const jobType = pgEnum("job_type", [
  "sync_repositories",
  "analyze_repository",
  "aggregate_contributions",
  "generate_release_notes",
]);

export const analysisStatus = pgEnum("analysis_status", [
  "pending",
  "processing",
  "completed",
  "failed",
]);

export const techCategory = pgEnum("tech_category", [
  "language",
  "frontend",
  "backend",
  "database",
  "cloud",
  "devops",
  "testing",
  "tools",
]);

export const techSource = pgEnum("tech_source", ["detected", "ai", "user"]);

export const contributionType = pgEnum("contribution_type", [
  "commit",
  "pull_request",
  "issue",
  "release",
  "repository_created",
  "calendar_day",
]);

export const analyticsEventType = pgEnum("analytics_event_type", [
  "portfolio_view",
  "project_view",
]);

/* ------------------------------------------------------------------ users */

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name"),
    email: text("email"),
    /** scrypt hash; null for GitHub-only accounts. */
    passwordHash: text("password_hash"),
    username: text("username").notNull(),
    avatarUrl: text("avatar_url"),
    bio: text("bio"),
    headline: text("headline"),
    location: text("location"),
    githubUsername: text("github_username"),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    onboardingDismissed: boolean("onboarding_dismissed").notNull().default(false),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("users_username_key").on(sql`lower(${t.username})`),
    uniqueIndex("users_email_key").on(sql`lower(${t.email})`),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** SHA-256 of the opaque cookie token. The raw token is never stored. */
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("sessions_token_hash_key").on(t.tokenHash), index("sessions_user_idx").on(t.userId)],
);

export const authTokenPurpose = pgEnum("auth_token_purpose", ["password_reset", "email_verification"]);

/** Single-use, short-lived tokens for password reset and email verification. Only hashes are stored. */
export const authTokens = pgTable(
  "auth_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: authTokenPurpose("purpose").notNull(),
    tokenHash: text("token_hash").notNull(),
    /** For email verification: the address being verified (it may change before use). */
    email: text("email"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("auth_tokens_hash_key").on(t.tokenHash), index("auth_tokens_user_idx").on(t.userId, t.purpose)],
);

/**
 * Fixed-window rate-limit counters shared by every app instance. Keys are
 * SHA-256 hashed so IP addresses are never stored in clear text.
 */
/**
 * Early-access waitlist. Emails are stored lower-cased; `invitedAt` is set by
 * `npm run waitlist invite`, and only invited emails may sign up while
 * SIGNUP_MODE=waitlist.
 */
export const waitlist = pgTable(
  "waitlist",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    /** Where the signup came from (a short ref such as "x" or "linkedin"), if the link carried one. */
    source: text("source"),
    invitedAt: timestamp("invited_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("waitlist_email_key").on(t.email)],
);

export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").primaryKey(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [index("rate_limits_window_idx").on(t.windowStart)],
);

export const githubAccounts = pgTable(
  "github_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    githubId: bigint("github_id", { mode: "number" }).notNull(),
    login: text("login").notNull(),
    accessTokenEncrypted: text("access_token_encrypted").notNull(),
    tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
    scopes: text("scopes").array().notNull().default(sql`'{}'::text[]`),
    privateReposAuthorized: boolean("private_repos_authorized").notNull().default(false),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    connectedAt: timestamp("connected_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("github_accounts_user_key").on(t.userId),
    uniqueIndex("github_accounts_github_id_key").on(t.githubId),
  ],
);

/* ----------------------------------------------------------- repositories */

export const repositories = pgTable(
  "repositories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    githubRepoId: bigint("github_repo_id", { mode: "number" }).notNull(),
    name: text("name").notNull(),
    fullName: text("full_name").notNull(),
    description: text("description"),
    readme: text("readme"),
    primaryLanguage: text("primary_language"),
    /** bytes per language, as reported by GitHub. */
    languages: jsonb("languages").$type<Record<string, number>>().notNull().default({}),
    topics: text("topics").array().notNull().default(sql`'{}'::text[]`),
    stars: integer("stars").notNull().default(0),
    forks: integer("forks").notNull().default(0),
    visibility: text("visibility").notNull().default("public"),
    isFork: boolean("is_fork").notNull().default(false),
    isArchived: boolean("is_archived").notNull().default(false),
    homepageUrl: text("homepage_url"),
    repositoryUrl: text("repository_url").notNull(),
    defaultBranch: text("default_branch").notNull().default("main"),
    license: text("license"),
    githubCreatedAt: timestamp("github_created_at", { withTimezone: true }),
    githubUpdatedAt: timestamp("github_updated_at", { withTimezone: true }),
    githubPushedAt: timestamp("github_pushed_at", { withTimezone: true }),
    /** pushed_at value the detail fields (README, languages, …) were fetched for. */
    detailsSyncedForPushAt: timestamp("details_synced_for_push_at", { withTimezone: true }),
    /** user marked it for import into Buildfolio. */
    selected: boolean("selected").notNull().default(false),
    /** clearly-labelled sample data created in demo mode. */
    isDemo: boolean("is_demo").notNull().default(false),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("repositories_user_repo_key").on(t.userId, t.githubRepoId),
    index("repositories_user_idx").on(t.userId),
  ],
);

export const releases = pgTable(
  "releases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    repositoryId: uuid("repository_id")
      .notNull()
      .references(() => repositories.id, { onDelete: "cascade" }),
    githubReleaseId: bigint("github_release_id", { mode: "number" }).notNull(),
    tagName: text("tag_name").notNull(),
    name: text("name"),
    body: text("body"),
    isPrerelease: boolean("is_prerelease").notNull().default(false),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    url: text("url"),
  },
  (t) => [uniqueIndex("releases_repo_release_key").on(t.repositoryId, t.githubReleaseId)],
);

export const projectAnalyses = pgTable(
  "project_analyses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    repositoryId: uuid("repository_id")
      .notNull()
      .references(() => repositories.id, { onDelete: "cascade" }),
    status: analysisStatus("status").notNull().default("pending"),
    /** Zod-validated case study. Null until completed. */
    generatedContent: jsonb("generated_content").$type<CaseStudy>(),
    /** The sanitized, size-limited evidence bundle sent to the model. */
    evidence: jsonb("evidence").$type<AnalysisEvidence>(),
    confidence: real("confidence"),
    /** Claude model id, or "heuristic" when no AI key is configured. */
    model: text("model"),
    /** Token usage reported by the API (null for heuristic runs), for spend tracking. */
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    error: text("error"),
    jobId: uuid("job_id"),
    analyzedAt: timestamp("analyzed_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("project_analyses_repo_idx").on(t.repositoryId, t.createdAt)],
);

/* --------------------------------------------------------------- projects */

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    repositoryId: uuid("repository_id").references(() => repositories.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    shortDescription: text("short_description"),
    content: jsonb("content").$type<ProjectContent>().notNull(),
    screenshots: jsonb("screenshots").$type<Screenshot[]>().notNull().default([]),
    githubUrl: text("github_url"),
    liveUrl: text("live_url"),
    tone: text("tone").notNull().default("professional"),
    featured: boolean("featured").notNull().default(false),
    published: boolean("published").notNull().default(false),
    /** hidden from the public portfolio even if published. */
    hidden: boolean("hidden").notNull().default(false),
    displayOrder: integer("display_order").notNull().default(0),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("projects_user_slug_key").on(t.userId, t.slug),
    uniqueIndex("projects_repository_key").on(t.repositoryId),
    index("projects_user_order_idx").on(t.userId, t.displayOrder),
  ],
);

export const technologies = pgTable(
  "technologies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    category: techCategory("category").notNull(),
    icon: text("icon"),
  },
  (t) => [uniqueIndex("technologies_name_key").on(sql`lower(${t.name})`)],
);

export const projectTechnologies = pgTable(
  "project_technologies",
  {
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    technologyId: uuid("technology_id")
      .notNull()
      .references(() => technologies.id, { onDelete: "cascade" }),
    source: techSource("source").notNull(),
    /** 0..1 — 1 means verified from a manifest/config file. */
    confidence: real("confidence").notNull().default(1),
    evidence: text("evidence"),
    highlighted: boolean("highlighted").notNull().default(false),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.technologyId] }),
    index("project_technologies_tech_idx").on(t.technologyId),
  ],
);

/* -------------------------------------------------------------- portfolio */

export const portfolios = pgTable(
  "portfolios",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    theme: text("theme").notNull().default("dark"),
    accentColor: text("accent_color").notNull().default("#7c5cff"),
    published: boolean("published").notNull().default(false),
    customDomain: text("custom_domain"),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    contactEmail: text("contact_email"),
    socialLinks: jsonb("social_links").$type<SocialLinks>().notNull().default({}),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("portfolios_user_key").on(t.userId),
    uniqueIndex("portfolios_custom_domain_key").on(t.customDomain),
  ],
);

export const portfolioSections = pgTable(
  "portfolio_sections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    portfolioId: uuid("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title"),
    content: jsonb("content").$type<PortfolioSectionContent>().notNull().default({}),
    visible: boolean("visible").notNull().default(true),
    displayOrder: integer("display_order").notNull().default(0),
  },
  (t) => [index("portfolio_sections_portfolio_idx").on(t.portfolioId, t.displayOrder)],
);

/* ---------------------------------------------------------- contributions */

export const contributions = pgTable(
  "contributions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    repositoryId: uuid("repository_id").references(() => repositories.id, { onDelete: "set null" }),
    type: contributionType("type").notNull(),
    /** Stable id from GitHub (commit sha, PR node id, date for calendar days…). */
    externalId: text("external_id").notNull(),
    /** full_name of the repository, kept for external repos we don't track. */
    repoFullName: text("repo_full_name"),
    isOwnRepository: boolean("is_own_repository").notNull().default(true),
    isPrivate: boolean("is_private").notNull().default(false),
    count: integer("count").notNull().default(1),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  },
  (t) => [
    uniqueIndex("contributions_user_type_ext_key").on(t.userId, t.type, t.externalId),
    index("contributions_user_time_idx").on(t.userId, t.occurredAt),
  ],
);

/* --------------------------------------------------------- release notes */

export const releaseNotes = pgTable(
  "release_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    version: text("version").notNull(),
    title: text("title").notNull(),
    content: jsonb("content").$type<ReleaseNoteContent>().notNull(),
    releaseDate: timestamp("release_date", { withTimezone: true }),
    published: boolean("published").notNull().default(false),
    /** "ai", "heuristic" or "user". */
    source: text("source").notNull().default("heuristic"),
    ...timestamps,
  },
  (t) => [uniqueIndex("release_notes_project_version_key").on(t.projectId, t.version)],
);

/* -------------------------------------------------------------- analytics */

export const analyticsEvents = pgTable(
  "analytics_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    portfolioId: uuid("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    eventType: analyticsEventType("event_type").notNull(),
    /** Referrer hostname only — no full URLs, IPs or user agents are stored. */
    referrerHost: text("referrer_host"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  },
  (t) => [
    index("analytics_events_portfolio_time_idx").on(t.portfolioId, t.occurredAt),
    index("analytics_events_project_idx").on(t.projectId),
  ],
);

/**
 * Daily rollups of analytics events older than the raw-retention window.
 * Summaries read raw events and rollups together, so totals don't change
 * when events are rolled up.
 */
export const analyticsDaily = pgTable(
  "analytics_daily",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    portfolioId: uuid("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    eventType: analyticsEventType("event_type").notNull(),
    referrerHost: text("referrer_host"),
    count: integer("count").notNull(),
  },
  (t) => [
    uniqueIndex("analytics_daily_bucket_key")
      .on(t.portfolioId, t.day, t.eventType, sql`coalesce(${t.projectId}, '00000000-0000-0000-0000-000000000000'::uuid)`, sql`coalesce(${t.referrerHost}, '')`),
    index("analytics_daily_portfolio_day_idx").on(t.portfolioId, t.day),
  ],
);

/* ---------------------------------------------------------- usernames */

/** Previous usernames, so old /@name links redirect after a rename. */
export const usernameHistory = pgTable(
  "username_history",
  {
    username: text("username").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("username_history_username_key").on(sql`lower(${t.username})`), index("username_history_user_idx").on(t.userId)],
);

/* ------------------------------------------------------------ uploads */

/** Every stored upload, so unreferenced files can be deleted. */
export const uploads = pgTable(
  "uploads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Storage key (path inside the bucket or public/uploads). */
    key: text("key").notNull(),
    url: text("url").notNull(),
    kind: text("kind").notNull(),
    bytes: integer("bytes").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("uploads_key_key").on(t.key), index("uploads_user_idx").on(t.userId, t.createdAt)],
);

/* ------------------------------------------------------------------- jobs */

export const jobs = pgTable(
  "jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: jobType("type").notNull(),
    status: jobStatus("status").notNull().default("pending"),
    /** Dedupe key; only one pending/processing job may hold it at a time. */
    idempotencyKey: text("idempotency_key").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    progress: integer("progress").notNull().default(0),
    progressMessage: text("progress_message"),
    result: jsonb("result").$type<Record<string, unknown>>(),
    error: text("error"),
    attempts: integer("attempts").notNull().default(0),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("jobs_active_idempotency_key")
      .on(t.idempotencyKey)
      .where(sql`${t.status} in ('pending', 'processing')`),
    index("jobs_user_idx").on(t.userId, t.createdAt),
  ],
);

/* -------------------------------------------------------------- relations */

export const usersRelations = relations(users, ({ one, many }) => ({
  githubAccount: one(githubAccounts, { fields: [users.id], references: [githubAccounts.userId] }),
  repositories: many(repositories),
  projects: many(projects),
  portfolio: one(portfolios, { fields: [users.id], references: [portfolios.userId] }),
}));

export const githubAccountsRelations = relations(githubAccounts, ({ one }) => ({
  user: one(users, { fields: [githubAccounts.userId], references: [users.id] }),
}));

export const repositoriesRelations = relations(repositories, ({ one, many }) => ({
  user: one(users, { fields: [repositories.userId], references: [users.id] }),
  analyses: many(projectAnalyses),
  releases: many(releases),
  project: one(projects, { fields: [repositories.id], references: [projects.repositoryId] }),
}));

export const releasesRelations = relations(releases, ({ one }) => ({
  repository: one(repositories, { fields: [releases.repositoryId], references: [repositories.id] }),
}));

export const projectAnalysesRelations = relations(projectAnalyses, ({ one }) => ({
  repository: one(repositories, {
    fields: [projectAnalyses.repositoryId],
    references: [repositories.id],
  }),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  user: one(users, { fields: [projects.userId], references: [users.id] }),
  repository: one(repositories, { fields: [projects.repositoryId], references: [repositories.id] }),
  technologies: many(projectTechnologies),
  releaseNotes: many(releaseNotes),
}));

export const technologiesRelations = relations(technologies, ({ many }) => ({
  projects: many(projectTechnologies),
}));

export const projectTechnologiesRelations = relations(projectTechnologies, ({ one }) => ({
  project: one(projects, { fields: [projectTechnologies.projectId], references: [projects.id] }),
  technology: one(technologies, {
    fields: [projectTechnologies.technologyId],
    references: [technologies.id],
  }),
}));

export const portfoliosRelations = relations(portfolios, ({ one, many }) => ({
  user: one(users, { fields: [portfolios.userId], references: [users.id] }),
  sections: many(portfolioSections),
}));

export const portfolioSectionsRelations = relations(portfolioSections, ({ one }) => ({
  portfolio: one(portfolios, {
    fields: [portfolioSections.portfolioId],
    references: [portfolios.id],
  }),
}));

export const releaseNotesRelations = relations(releaseNotes, ({ one }) => ({
  project: one(projects, { fields: [releaseNotes.projectId], references: [projects.id] }),
}));

export type User = typeof users.$inferSelect;
export type Repository = typeof repositories.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type ProjectAnalysis = typeof projectAnalyses.$inferSelect;
export type Portfolio = typeof portfolios.$inferSelect;
export type PortfolioSection = typeof portfolioSections.$inferSelect;
export type Job = typeof jobs.$inferSelect;
export type ReleaseNote = typeof releaseNotes.$inferSelect;
export type Technology = typeof technologies.$inferSelect;
export type TechCategory = (typeof techCategory.enumValues)[number];
export type JobType = (typeof jobType.enumValues)[number];
