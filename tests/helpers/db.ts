import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/lib/db/schema";
import type { Database } from "@/lib/db/types";

/**
 * Fresh in-memory PostgreSQL (PGlite) with the real migrations applied, and
 * installed as the app's database for the duration of a test file.
 */
export async function setupTestDb(): Promise<{ db: Database; close: () => Promise<void> }> {
  const client = new PGlite();
  const db = drizzle(client, { schema }) as unknown as Database;
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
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
  await db.execute(
    // Order irrelevant with CASCADE.
    (await import("drizzle-orm")).sql`TRUNCATE users, technologies RESTART IDENTITY CASCADE`,
  );
}
