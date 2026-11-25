import "server-only";
import { revalidateTag, unstable_cache } from "next/cache";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { log } from "@/lib/logger";

/**
 * Cache helpers for public (anonymous) pages.
 *
 * Results go through JSON in Next's data cache, which would silently turn
 * Dates into strings. Dates are therefore encoded explicitly as {"$d": iso}
 * and revived on read. We never guess from string shape, so user text that
 * looks like a timestamp stays a string.
 */
function encode(value: unknown): string {
  return JSON.stringify(value, function (this: Record<string, unknown>, key, v) {
    const raw = this[key];
    return raw instanceof Date ? { $d: raw.toISOString() } : v;
  });
}

function decode<T>(text: string): T {
  return JSON.parse(text, (_key, v) =>
    v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 1 && typeof v.$d === "string" ? new Date(v.$d) : v,
  ) as T;
}

export const portfolioTag = (username: string) => `portfolio:${username.toLowerCase()}`;

/** Cache `load()` under `keyParts`, tagged so writes can invalidate it. 10-minute backstop. */
export async function cachedPublic<T>(keyParts: string[], tags: string[], load: () => Promise<T>): Promise<T> {
  const cached = unstable_cache(async () => encode(await load()), ["public", ...keyParts], { tags, revalidate: 600 });
  try {
    return decode<T>(await cached());
  } catch (err) {
    // Outside a Next.js request (tests, scripts) the cache is unavailable: fall back to a direct load.
    if (err instanceof Error && /incrementalCache|static generation store|outside a request/i.test(err.message)) return load();
    throw err;
  }
}

function revalidate(tag: string) {
  try {
    // { expire: 0 } = never serve stale after a write. The default "max" profile is
    // stale-while-revalidate: the first visitor after an unpublish would still see the page.
    revalidateTag(tag, { expire: 0 });
  } catch {
    // Not inside a Next.js request (tests, scripts): nothing is cached there anyway.
  }
}

/** Invalidate everything public about a user (portfolio and project pages). */
export async function invalidatePublicPortfolio(userId: string, extraUsernames: string[] = []): Promise<void> {
  try {
    const [row] = await db().select({ username: schema.users.username }).from(schema.users).where(eq(schema.users.id, userId));
    for (const name of new Set([...(row ? [row.username] : []), ...extraUsernames])) revalidate(portfolioTag(name));
  } catch (err) {
    log.warn("cache.invalidate_failed", { error: err, userId });
  }
}
