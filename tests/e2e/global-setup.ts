import postgres from "postgres";

/** Start every run from an empty database (schema is migrated by the web server command). */
export default async function globalSetup() {
  const url = process.env.E2E_DATABASE_URL ?? "postgres://buildfolio:buildfolio@localhost:5432/buildfolio_e2e";
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const [{ exists }] = await sql<{ exists: boolean }[]>`select to_regclass('public.users') is not null as exists`;
    if (exists) await sql`TRUNCATE users, technologies, rate_limits, waitlist RESTART IDENTITY CASCADE`;
  } finally {
    await sql.end();
  }
}
