import "server-only";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { env } from "@/lib/env";
import { hashPassword } from "@/lib/auth/password";
import { revokeOtherSessions } from "@/lib/auth/session";
import { actionEmail, sendEmail, type SendResult } from "@/lib/email";
import type { User } from "@/lib/db/schema";
import { consumeToken, issueToken } from "./auth-token.service";
import { findUserByEmail, getUserById } from "./user.service";

/* --------------------------------------------------------- password reset */

/**
 * Start a password reset. Always resolves the same way whether or not the
 * email exists, so the endpoint can't be used to enumerate accounts.
 * GitHub-only accounts may use this to add a password (their email was
 * verified by GitHub).
 */
export async function requestPasswordReset(email: string): Promise<void> {
  const user = await findUserByEmail(email);
  if (!user?.email) return;
  if (!user.passwordHash && !user.emailVerifiedAt) return; // never set a password via an unverified address
  const token = await issueToken(user.id, "password_reset");
  await sendEmail(
    actionEmail({
      to: user.email,
      subject: "Reset your Buildfolio password",
      heading: "Reset your password",
      body: "Someone (hopefully you) asked to reset the password for your Buildfolio account. This link works once and expires in one hour.",
      actionLabel: "Choose a new password",
      actionUrl: `${env().APP_URL}/reset-password?token=${encodeURIComponent(token)}`,
      footer: "Didn't ask for this? You can ignore this email — your password won't change.",
    }),
  );
}

/** Complete a reset: set the password and sign out every existing session. */
export async function resetPassword(token: string, password: string): Promise<User | null> {
  const consumed = await consumeToken(token, "password_reset");
  if (!consumed) return null;
  const [user] = await db()
    .update(schema.users)
    .set({ passwordHash: await hashPassword(password), emailVerifiedAt: sql`coalesce(${schema.users.emailVerifiedAt}, now())` })
    .where(eq(schema.users.id, consumed.userId))
    .returning();
  await revokeOtherSessions(consumed.userId);
  return user ?? null;
}

/* ------------------------------------------------------ email verification */

export async function sendVerificationEmail(user: User): Promise<SendResult | null> {
  if (!user.email || user.emailVerifiedAt) return null;
  const token = await issueToken(user.id, "email_verification", user.email);
  return sendEmail(
    actionEmail({
      to: user.email,
      subject: "Confirm your email for Buildfolio",
      heading: "Confirm your email",
      body: "Confirm this address so you can recover your account if you ever lose access. The link expires in 48 hours.",
      actionLabel: "Confirm email",
      actionUrl: `${env().APP_URL}/api/auth/verify-email?token=${encodeURIComponent(token)}`,
      footer: "If you didn't create a Buildfolio account, you can ignore this email.",
    }),
  );
}

/** Marks the email verified, provided it hasn't changed since the link was sent. */
export async function verifyEmail(token: string): Promise<boolean> {
  const consumed = await consumeToken(token, "email_verification");
  if (!consumed?.email) return false;
  const rows = await db()
    .update(schema.users)
    .set({ emailVerifiedAt: new Date() })
    .where(and(eq(schema.users.id, consumed.userId), sql`lower(${schema.users.email}) = lower(${consumed.email})`))
    .returning({ id: schema.users.id });
  return rows.length > 0;
}

/* -------------------------------------------------------------- data export */

/**
 * Everything Buildfolio stores about a user, as JSON. Credentials (password
 * hash, GitHub token, session/token hashes) and raw evidence bundles are left out.
 */
export async function exportUserData(userId: string) {
  const user = await getUserById(userId);
  if (!user) return null;
  const { passwordHash: _ph, ...profile } = user;

  const [account, portfolio, repositories, projects, analyses, technologies, notes, contributions, views] = await Promise.all([
    db()
      .select({ login: schema.githubAccounts.login, scopes: schema.githubAccounts.scopes, privateReposAuthorized: schema.githubAccounts.privateReposAuthorized, connectedAt: schema.githubAccounts.connectedAt, lastSyncedAt: schema.githubAccounts.lastSyncedAt })
      .from(schema.githubAccounts)
      .where(eq(schema.githubAccounts.userId, userId)),
    db().query.portfolios.findFirst({ where: eq(schema.portfolios.userId, userId), with: { sections: true } }),
    db().select().from(schema.repositories).where(eq(schema.repositories.userId, userId)),
    db().select().from(schema.projects).where(eq(schema.projects.userId, userId)),
    db()
      .select({ id: schema.projectAnalyses.id, repositoryId: schema.projectAnalyses.repositoryId, status: schema.projectAnalyses.status, model: schema.projectAnalyses.model, confidence: schema.projectAnalyses.confidence, generatedContent: schema.projectAnalyses.generatedContent, analyzedAt: schema.projectAnalyses.analyzedAt })
      .from(schema.projectAnalyses)
      .innerJoin(schema.repositories, eq(schema.repositories.id, schema.projectAnalyses.repositoryId))
      .where(eq(schema.repositories.userId, userId))
      .orderBy(desc(schema.projectAnalyses.createdAt)),
    db()
      .select({ projectId: schema.projectTechnologies.projectId, name: schema.technologies.name, category: schema.technologies.category, source: schema.projectTechnologies.source, highlighted: schema.projectTechnologies.highlighted })
      .from(schema.projectTechnologies)
      .innerJoin(schema.technologies, eq(schema.technologies.id, schema.projectTechnologies.technologyId))
      .innerJoin(schema.projects, eq(schema.projects.id, schema.projectTechnologies.projectId))
      .where(eq(schema.projects.userId, userId)),
    db()
      .select({ note: schema.releaseNotes })
      .from(schema.releaseNotes)
      .innerJoin(schema.projects, eq(schema.projects.id, schema.releaseNotes.projectId))
      .where(eq(schema.projects.userId, userId)),
    db().select().from(schema.contributions).where(eq(schema.contributions.userId, userId)),
    db()
      .select({ day: sql<string>`to_char(date_trunc('day', ${schema.analyticsEvents.occurredAt}), 'YYYY-MM-DD')`, eventType: schema.analyticsEvents.eventType, n: count() })
      .from(schema.analyticsEvents)
      .innerJoin(schema.portfolios, eq(schema.portfolios.id, schema.analyticsEvents.portfolioId))
      .where(eq(schema.portfolios.userId, userId))
      .groupBy(sql`1`, schema.analyticsEvents.eventType),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    format: "buildfolio-export/v1",
    profile,
    githubAccount: account[0] ?? null,
    portfolio: portfolio ?? null,
    repositories,
    projects: projects.map((p) => ({ ...p, technologies: technologies.filter((t) => t.projectId === p.id) })),
    analyses,
    releaseNotes: notes.map((n) => n.note),
    contributions,
    analytics: { dailyViews: views.map((v) => ({ ...v, n: Number(v.n) })) },
  };
}
