import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import { migrate as migratePostgres } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { sql } from "drizzle-orm";
import * as schema from "@/lib/db/schema";
import type { Database } from "@/lib/db/types";

/**
 * Test database with the real migrations applied, installed as the app's
 * database for the duration of a test file.
 *
 * - Default: in-memory PGlite (fast, no server needed).
 * - TEST_DATABASE_URL set: a real PostgreSQL server through the same
 *   postgres-js driver production uses. Driver-level differences (e.g. how
 *   Date parameters are serialised) only show up here, so CI runs both.
 */
export async function setupTestDb(): Promise<{ db: Database; close: () => Promise<void> }> {
  const url = process.env.TEST_DATABASE_URL;
  if (url) {
    const client = postgres(url, { max: 4, onnotice: () => {} });
    const db = drizzlePostgres(client, { schema }) as unknown as Database;
    await migratePostgres(drizzlePostgres(client), { migrationsFolder: "./drizzle" });
    globalThis.__buildfolioTestDb = db;
    return {
      db,
      close: async () => {
        globalThis.__buildfolioTestDb = undefined;
        await client.end();
      },
    };
  }
  const client = new PGlite();
  const db = drizzlePglite(client, { schema }) as unknown as Database;
  await migratePglite(drizzlePglite(client), { migrationsFolder: "./drizzle" });
  globalThis.__buildfolioTestDb = db;
  return {
    db,
    close: async () => {
      globalThis.__buildfolioTestDb = undefined;
      await client.close();
    },
  };
}

export async function resetTables(db: Database) {
  await db.execute(sql`TRUNCATE users, technologies, rate_limits, waitlist RESTART IDENTITY CASCADE`);
}
