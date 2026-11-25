import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import { env } from "@/lib/env";
import { log } from "@/lib/logger";
import type { Database } from "./types";

declare global {
  var __buildfolioDb: Database | undefined;
  var __buildfolioTestDb: Database | undefined;
}

/**
 * Connection pool sizing for serverless.
 *
 * Every function instance gets its own pool, and Vercel may run dozens of
 * instances at once, so per-instance pools must be tiny and the database
 * must sit behind a pooler (Supabase's transaction pooler, port 6543;
 * PgBouncer-style servers in general). The pooler multiplexes thousands of
 * client connections onto a few real Postgres connections.
 */
export function poolConfig(url: string, nodeEnv: string, override?: number) {
  const pooled = /:6543(\/|$)/.test(new URL(url).host + "/") || /pgbouncer=true|pooler/.test(url);
  const max = override ?? (nodeEnv === "production" ? (pooled ? 3 : 2) : 10);
  return {
    pooled,
    options: {
      max,
      // Transaction poolers don't support prepared statements.
      prepare: !pooled,
      idle_timeout: 20,
      connect_timeout: 10,
      max_lifetime: 60 * 30,
    },
  };
}

function create(): Database {
  const { DATABASE_URL, NODE_ENV, DATABASE_POOL_MAX } = env();
  const { pooled, options } = poolConfig(DATABASE_URL, NODE_ENV, DATABASE_POOL_MAX);
  if (NODE_ENV === "production" && !pooled && /supabase\.(co|com)/.test(DATABASE_URL)) {
    log.warn("db.direct_connection_in_production", {
      hint: "Use Supabase's transaction pooler (port 6543) so serverless instances don't exhaust Postgres connections.",
    });
  }
  const client = postgres(DATABASE_URL, options);
  return drizzle(client, { schema }) as unknown as Database;
}

/** Lazily-created singleton (kept on globalThis to survive dev hot reloads and reuse across warm invocations). */
export function db(): Database {
  if (globalThis.__buildfolioTestDb) return globalThis.__buildfolioTestDb;
  if (!globalThis.__buildfolioDb) globalThis.__buildfolioDb = create();
  return globalThis.__buildfolioDb;
}

export { schema };
