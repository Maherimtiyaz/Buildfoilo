import "server-only";
import { and, asc, eq, isNull, lt, or } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { purgeRateLimits } from "@/lib/security/rate-limit";
import { log } from "@/lib/logger";
import type { Job } from "@/lib/db/schema";
import { createJob } from "./job.service";

export const RESYNC_AFTER_MS = 20 * 60 * 60 * 1000;
export const MAX_ACCOUNTS_PER_RUN = 50;

/**
 * Daily housekeeping, triggered by the Inngest cron or the Vercel Cron route:
 * 1. queue a repository sync for each connected account not synced in ~a day
 *    (the sync job also refreshes contribution data), oldest first, capped
 *    per run so a single invocation stays bounded;
 * 2. purge expired sessions, used/expired auth tokens and stale rate-limit counters.
 *
 * Returns the newly created jobs; the caller dispatches them.
 */
export async function runDailyMaintenance(now = new Date()): Promise<{ queued: Job[]; purged: { sessions: number; tokens: number } }> {
  const due = await db()
    .select({ userId: schema.githubAccounts.userId })
    .from(schema.githubAccounts)
    .where(or(isNull(schema.githubAccounts.lastSyncedAt), lt(schema.githubAccounts.lastSyncedAt, new Date(now.getTime() - RESYNC_AFTER_MS))))
    .orderBy(asc(schema.githubAccounts.lastSyncedAt))
    .limit(MAX_ACCOUNTS_PER_RUN);

  const queued: Job[] = [];
  for (const { userId } of due) {
    // Same idempotency key as manual syncs: never runs twice concurrently for an account.
    const { job, created } = await createJob({ userId, type: "sync_repositories", idempotencyKey: `sync:${userId}`, payload: { scheduled: true } });
    if (created) queued.push(job);
  }

  const sessions = await db().delete(schema.sessions).where(lt(schema.sessions.expiresAt, now)).returning({ id: schema.sessions.id });
  const tokens = await db()
    .delete(schema.authTokens)
    .where(or(lt(schema.authTokens.expiresAt, now), and(eq(schema.authTokens.purpose, "password_reset"), lt(schema.authTokens.createdAt, new Date(now.getTime() - 86400_000)))))
    .returning({ id: schema.authTokens.id });
  await purgeRateLimits();

  const result = { queued, purged: { sessions: sessions.length, tokens: tokens.length } };
  log.info("maintenance.daily", { queued: queued.length, due: due.length, ...result.purged });
  return result;
}
