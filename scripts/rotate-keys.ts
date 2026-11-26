/**
 * Re-encrypt all stored secrets with the current ENCRYPTION_KEY.
 *
 *   1. Set the new key as ENCRYPTION_KEY and the old one in ENCRYPTION_KEYS_PREVIOUS; deploy.
 *   2. Run: npm run keys:rotate   (with the same environment)
 *   3. Remove the old key from ENCRYPTION_KEYS_PREVIOUS; deploy.
 *
 * Framework-free on purpose: it uses the same envelope module as the app.
 */
import "dotenv/config";
import postgres from "postgres";
import { isCurrent, keyRing, seal, unseal } from "../src/lib/security/envelope";

async function main() {
  const { DATABASE_URL, ENCRYPTION_KEY, ENCRYPTION_KEYS_PREVIOUS } = process.env;
  if (!DATABASE_URL || !ENCRYPTION_KEY) throw new Error("DATABASE_URL and ENCRYPTION_KEY are required");
  const ring = keyRing(ENCRYPTION_KEY, ENCRYPTION_KEYS_PREVIOUS);
  const sql = postgres(DATABASE_URL, { max: 1, prepare: !DATABASE_URL.includes(":6543"), onnotice: () => {} });
  let rewritten = 0;
  try {
    const rows = await sql<{ id: string; access_token_encrypted: string }[]>`select id, access_token_encrypted from github_accounts`;
    for (const row of rows) {
      if (isCurrent(ring, row.access_token_encrypted)) continue;
      const next = seal(ring, unseal(ring, row.access_token_encrypted));
      await sql`update github_accounts set access_token_encrypted = ${next} where id = ${row.id}`;
      rewritten++;
    }
  } finally {
    await sql.end();
  }
  console.log(`✓ re-encrypted ${rewritten} token(s) with key ${ring.current.id}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
