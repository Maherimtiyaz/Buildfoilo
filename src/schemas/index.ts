/**
 * Shared Zod schemas. Everything persisted in JSON columns or accepted from a
 * client goes through one of these.
 */
import { z } from "zod";
import { imageUrl, safeHttpUrl } from "@/lib/validation/url";

export * from "./case-study";

/* ------------------------------------------------------------- usernames */

export const RESERVED_USERNAMES = new Set([
  "admin", "api", "app", "auth", "blog", "dashboard", "docs", "examples", "features",
  "help", "how-it-works", "login", "logout", "new", "pricing", "privacy", "root",
  "settings", "signup", "static", "support", "terms", "u", "www", "buildfolio",
  "about", "contact", "sitemap", "robots", "_next", "public",
]);

export const usernameSchema = z
  .string()
  .trim()
  .min(3, "Use at least 3 characters")
  .max(39, "Use at most 39 characters")
  .regex(
    /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9]))*$/,
    "Letters, numbers and single hyphens only; cannot start or end with a hyphen",
  )
  .refine((v) => !RESERVED_USERNAMES.has(v.toLowerCase()), "This username is reserved");

/* ---------------------------------------------------------------- auth */

export const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email").max(254);
export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(200, "Use at most 200 characters");

export const signupSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(80),
  email: emailSchema,
  password: passwordSchema,
});

export const waitlistSchema = z.object({
  email: emailSchema,
  /** Optional referral tag from the link (?ref=x). */
  source: z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{1,32}$/).optional().catch(undefined),
  /** Honeypot: hidden from people, filled in by bots. */
  website: z.string().max(200).optional(),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password").max(200),
});

/* --------------------------------------------------------- project content */

export const SECTION_KINDS = [
  "overview",
  "problem",
  "solution",
  "features",
  "implementation",
  "architecture",
  "challenges",
  "contributions",
  "highlights",
  "improvements",
  "custom",
] as const;
export type SectionKind = (typeof SECTION_KINDS)[number];

export const SECTION_TITLES: Record<SectionKind, string> = {
  overview: "Overview",
  problem: "Problem",
  solution: "Solution",
  features: "Key features",
  implementation: "Technical implementation",
  architecture: "Architecture",
  challenges: "Engineering challenges",
  contributions: "Contributions",
  highlights: "Development highlights",
  improvements: "Potential improvements",
  custom: "Custom section",
};

export const claimBasisSchema = z.enum(["verified", "inferred", "mixed", "user"]);

export const projectSectionSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(SECTION_KINDS),
  title: z.string().trim().min(1).max(120),
  /** Markdown. Rendered with a sanitizing renderer, never as raw HTML. */
  body: z.string().max(20_000),
  visible: z.boolean().default(true),
  /** Once true, automatic regeneration never overwrites `body` silently. */
  userEdited: z.boolean().default(false),
  source: z.enum(["ai", "heuristic", "user"]).default("user"),
  basis: claimBasisSchema.default("user"),
  evidence: z.array(z.string().max(300)).max(30).default([]),
  /** AI output waiting for the user to accept, when the section was user-edited. */
  pendingSuggestion: z.string().max(20_000).nullable().default(null),
});
export type ProjectSection = z.infer<typeof projectSectionSchema>;

export const projectContentSchema = z.object({
  version: z.literal(1).default(1),
  sections: z.array(projectSectionSchema).max(40),
  /** Generated section kinds the user deleted; regeneration won't re-add them. */
  dismissedKinds: z.array(z.enum(SECTION_KINDS)).default([]),
});
export type ProjectContent = z.infer<typeof projectContentSchema>;

export const screenshotSchema = z.object({
  url: imageUrl,
  alt: z.string().max(200).default(""),
});
export type Screenshot = z.infer<typeof screenshotSchema>;

export const TONES = ["professional", "concise", "technical", "conversational"] as const;
export type Tone = (typeof TONES)[number];

export const projectUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    shortDescription: z.string().trim().max(300).nullable(),
    content: projectContentSchema,
    screenshots: z.array(screenshotSchema).max(12),
    githubUrl: safeHttpUrl.nullable(),
    liveUrl: safeHttpUrl.nullable(),
    tone: z.enum(TONES),
    featured: z.boolean(),
    hidden: z.boolean(),
    displayOrder: z.number().int().min(0).max(10_000),
    customTechnologies: z.array(z.string().trim().min(1).max(40)).max(40),
    highlightedTechnologies: z.array(z.string().trim().min(1).max(40)).max(40),
  })
  .partial();
export type ProjectUpdate = z.infer<typeof projectUpdateSchema>;

/* ------------------------------------------------------------- portfolio */

export const PORTFOLIO_SECTION_TYPES = [
  "about",
  "featured",
  "projects",
  "stack",
  "contributions",
  "activity",
  "experience",
  "custom",
  "contact",
] as const;
export type PortfolioSectionType = (typeof PORTFOLIO_SECTION_TYPES)[number];

export const portfolioItemSchema = z.object({
  title: z.string().trim().max(120),
  subtitle: z.string().trim().max(160).optional(),
  period: z.string().trim().max(60).optional(),
  description: z.string().max(2000).optional(),
  url: safeHttpUrl.optional(),
});

export const portfolioSectionContentSchema = z.object({
  body: z.string().max(10_000).optional(),
  items: z.array(portfolioItemSchema).max(30).optional(),
});
export type PortfolioSectionContent = z.infer<typeof portfolioSectionContentSchema>;

export const socialLinksSchema = z.object({
  github: safeHttpUrl.optional(),
  linkedin: safeHttpUrl.optional(),
  x: safeHttpUrl.optional(),
  website: safeHttpUrl.optional(),
  mastodon: safeHttpUrl.optional(),
});
export type SocialLinks = z.infer<typeof socialLinksSchema>;

export const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex color like #7c5cff");

export const portfolioSectionInputSchema = z.object({
  id: z.string().uuid().optional(),
  type: z.enum(PORTFOLIO_SECTION_TYPES),
  title: z.string().trim().max(120).nullable(),
  content: portfolioSectionContentSchema,
  visible: z.boolean(),
});

export const portfolioUpdateSchema = z
  .object({
    username: usernameSchema,
    name: z.string().trim().min(1).max(80),
    headline: z.string().trim().max(140).nullable(),
    bio: z.string().trim().max(2000).nullable(),
    location: z.string().trim().max(80).nullable(),
    avatarUrl: imageUrl.nullable(),
    theme: z.enum(["dark", "light"]),
    accentColor: hexColorSchema,
    seoTitle: z.string().trim().max(70).nullable(),
    seoDescription: z.string().trim().max(160).nullable(),
    contactEmail: emailSchema.nullable(),
    socialLinks: socialLinksSchema,
    sections: z.array(portfolioSectionInputSchema).max(20),
  })
  .partial();
export type PortfolioUpdate = z.infer<typeof portfolioUpdateSchema>;

/* ----------------------------------------------------------- release notes */

export const releaseNoteContentSchema = z.object({
  summary: z.string().max(2000),
  features: z.array(z.string().max(500)).max(50),
  improvements: z.array(z.string().max(500)).max(50),
  fixes: z.array(z.string().max(500)).max(50),
  breakingChanges: z
    .array(z.object({ text: z.string().max(500), evidence: z.string().max(300) }))
    .max(20),
});
export type ReleaseNoteContent = z.infer<typeof releaseNoteContentSchema>;

export const releaseNoteUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(160),
    content: releaseNoteContentSchema,
    published: z.boolean(),
  })
  .partial();

/* -------------------------------------------------------------- analytics */

export const trackEventSchema = z.object({
  username: usernameSchema,
  projectSlug: z.string().max(120).optional(),
  referrer: z.string().max(2000).optional(),
});

export const dateRangeSchema = z.enum(["30d", "90d", "12m", "all"]);
export type DateRange = z.infer<typeof dateRangeSchema>;
