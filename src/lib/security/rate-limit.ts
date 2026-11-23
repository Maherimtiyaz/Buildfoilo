import "server-only";
import { lt, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { sha256 } from "@/lib/security/crypto";
import { log } from "@/lib/logger";

/**
 * Fixed-window rate limiter shared by every app instance (serverless functions
 * don't share memory, so an in-process counter would reset per instance).
 *
 * One atomic upsert per check: if the stored window has expired it restarts at
 * 1, otherwise it increments. Keys are hashed, so client IPs aren't stored.
 * If the database is unavailable we fall back to a per-process counter rather
 * than failing open completely.
 */
export type RateLimitResult = { allowed: boolean; remaining: number; resetAt: number };

export async function rateLimit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  const now = new Date();
  const windowStartCutoff = new Date(now.getTime() - windowMs);
  try {
    const [row] = await db()
      .insert(schema.rateLimits)
      .values({ key: sha256(key), windowStart: now, count: 1 })
      .onConflictDoUpdate({
        target: schema.rateLimits.key,
        set: {
          count: sql`case when ${schema.rateLimits.windowStart} <= ${windowStartCutoff} then 1 else ${schema.rateLimits.count} + 1 end`,
          windowStart: sql`case when ${schema.rateLimits.windowStart} <= ${windowStartCutoff} then ${now} else ${schema.rateLimits.windowStart} end`,
        },
      })
      .returning({ count: schema.rateLimits.count, windowStart: schema.rateLimits.windowStart });
    const count = row?.count ?? 1;
    const resetAt = (row?.windowStart ?? now).getTime() + windowMs;
    return { allowed: count <= limit, remaining: Math.max(0, limit - count), resetAt };
  } catch (err) {
    log.warn("rate_limit.db_unavailable", { error: err instanceof Error ? err.message : String(err) });
    return memoryRateLimit(key, limit, windowMs);
  }
}

/** Delete counters whose window ended long ago (called from the daily maintenance job). */
export async function purgeRateLimits(olderThanMs = 24 * 60 * 60 * 1000): Promise<void> {
  await db().delete(schema.rateLimits).where(lt(schema.rateLimits.windowStart, new Date(Date.now() - olderThanMs)));
}

/* ------------------------------------------------ per-process fallback */

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

export function memoryRateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }
  bucket.count += 1;
  if (buckets.size > 10_000) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }
  return { allowed: bucket.count <= limit, remaining: Math.max(0, limit - bucket.count), resetAt: bucket.resetAt };
}
