import "server-only";
import { and, asc, eq, isNull, lt, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { purgeRateLimits } from "@/lib/security/rate-limit";
import { log } from "@/lib/logger";
import type { Job } from "@/lib/db/schema";
import { createJob } from "./job.service";
import { rollupAnalytics } from "./analytics.service";
import { deleteOrphanedUploads } from "./upload.service";

export const RESYNC_AFTER_MS = 20 * 60 * 60 * 1000;
export const MAX_ACCOUNTS_PER_RUN = 50;
/** Evidence bundles (up to ~90 KB each) are kept only on each repository's newest analyses. */
export const EVIDENCE_KEEP_PER_REPO = 2;
const FAILED_ANALYSIS_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Storage hygiene for analyses. Every re-analysis stores a fresh evidence
 * bundle; without pruning that grows by gigabytes at 10k users. Section
 * regeneration only ever reads the latest completed analysis, so older
 * bundles are dropped (the validated case study itself is kept). Failed
 * runs older than 30 days are deleted outright.
 */
export async function pruneAnalyses(now = new Date()): Promise<{ evidenceCleared: number; failedDeleted: number }> {
  const cleared = await db().execute<{ id: string }>(sql`
    update ${schema.projectAnalyses} set evidence = null
    where id in (
      select id from (
        select id, row_number() over (partition by repository_id order by created_at desc) as rn
        from ${schema.projectAnalyses}
        where evidence is not null
      ) ranked
      where rn > ${EVIDENCE_KEEP_PER_REPO}
    )
    returning id`);
  const failed = await db()
    .delete(schema.projectAnalyses)
    .where(and(eq(schema.projectAnalyses.status, "failed"), lt(schema.projectAnalyses.createdAt, new Date(now.getTime() - FAILED_ANALYSIS_RETENTION_MS))))
    .returning({ id: schema.projectAnalyses.id });
  const count = (r: unknown) => (Array.isArray(r) ? r.length : ((r as { rows?: unknown[] }).rows?.length ?? 0));
  return { evidenceCleared: count(cleared), failedDeleted: failed.length };
}

/**
 * Daily housekeeping, triggered by the Inngest cron or the Vercel Cron route:
 * 1. queue a repository sync for each connected account not synced in ~a day
 *    (the sync job also refreshes contribution data), oldest first, capped
 *    per run so a single invocation stays bounded;
 * 2. purge expired sessions, used/expired auth tokens and stale rate-limit counters;
 * 3. prune old analysis evidence bundles and stale failed analyses;
 * 4. roll raw analytics events older than 90 days into daily counts;
 * 5. delete uploads no longer referenced by any avatar or screenshot.
 *
 * Returns the newly created jobs; the caller dispatches them.
 */
export async function runDailyMaintenance(now = new Date()): Promise<{ queued: Job[]; purged: { sessions: number; tokens: number; evidenceCleared: number; failedAnalyses: number; analyticsRolledUp: number; uploadsDeleted: number } }> {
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
  const pruned = await pruneAnalyses(now);
  const { rolledUp } = await rollupAnalytics(now);
  const uploadsDeleted = await deleteOrphanedUploads(now);

  const result = {
    queued,
    purged: { sessions: sessions.length, tokens: tokens.length, evidenceCleared: pruned.evidenceCleared, failedAnalyses: pruned.failedDeleted, analyticsRolledUp: rolledUp, uploadsDeleted },
  };
  log.info("maintenance.daily", { queued: queued.length, due: due.length, ...result.purged });
  return result;
}
