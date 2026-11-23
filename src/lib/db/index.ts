import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import { env } from "@/lib/env";
import type { Database } from "./types";

declare global {
  var __buildfolioDb: Database | undefined;
  var __buildfolioTestDb: Database | undefined;
}

function create(): Database {
  const client = postgres(env().DATABASE_URL, {
    max: env().NODE_ENV === "production" ? 5 : 10,
    // Supabase's transaction pooler (port 6543) does not support prepared statements.
    prepare: !env().DATABASE_URL.includes(":6543"),
  });
  return drizzle(client, { schema }) as unknown as Database;
}

/** Lazily-created singleton (kept on globalThis to survive dev hot reloads). */
export function db(): Database {
  if (globalThis.__buildfolioTestDb) return globalThis.__buildfolioTestDb;
  if (!globalThis.__buildfolioDb) globalThis.__buildfolioDb = create();
  return globalThis.__buildfolioDb;
}

export { schema };
