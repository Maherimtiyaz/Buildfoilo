/**
 * Manage the early-access waitlist.
 *
 *   npm run waitlist -- list               newest first, with invite status
 *   npm run waitlist -- invite a@x.com b@y.com
 *   npm run waitlist -- invite --next 25   invite the 25 longest-waiting
 *   npm run waitlist -- export > list.csv  CSV of everyone (email, source, joined, invited)
 *   npm run waitlist -- remove a@x.com     forget an address (removal requests)
 *
 * Inviting only marks the address: send the invite email yourself (it should
 * link to /signup and say to use that address). While SIGNUP_MODE=waitlist,
 * only invited addresses can create an account.
 */
import "dotenv/config";
import postgres from "postgres";

type Row = { email: string; source: string | null; created_at: Date; invited_at: Date | null };

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");
  const sql = postgres(url, { max: 1, prepare: !url.includes(":6543"), onnotice: () => {} });
  const norm = (e: string) => e.trim().toLowerCase();
  try {
    if (cmd === "list") {
      const rows = await sql<Row[]>`select email, source, created_at, invited_at from waitlist order by created_at desc`;
      const invited = rows.filter((r) => r.invited_at).length;
      console.log(`${rows.length} on the waitlist, ${invited} invited\n`);
      for (const r of rows) console.log(`${r.invited_at ? "invited " : "waiting "} ${r.created_at.toISOString().slice(0, 10)}  ${r.email}${r.source ? `  (${r.source})` : ""}`);
    } else if (cmd === "invite") {
      let emails: string[];
      if (args[0] === "--next") {
        const n = Number(args[1]);
        if (!Number.isInteger(n) || n < 1) throw new Error("Usage: invite --next <count>");
        emails = (await sql<{ email: string }[]>`select email from waitlist where invited_at is null order by created_at asc limit ${n}`).map((r) => r.email);
      } else {
        emails = args.map(norm).filter((e) => /.+@.+\..+/.test(e));
        if (!emails.length) throw new Error("Usage: invite <email...> | --next <count>");
        for (const email of emails) await sql`insert into waitlist (email) values (${email}) on conflict (email) do nothing`;
      }
      const done = emails.length ? await sql<{ email: string }[]>`update waitlist set invited_at = now() where email in ${sql(emails)} and invited_at is null returning email` : [];
      console.log(`Invited ${done.length}:`);
      for (const r of done) console.log(`  ${r.email}`);
      if (done.length) console.log("\nSend each one an invite email linking to /signup (they must sign up with that address).");
    } else if (cmd === "export") {
      const rows = await sql<Row[]>`select email, source, created_at, invited_at from waitlist order by created_at asc`;
      const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
      console.log("email,source,joined_at,invited_at");
      for (const r of rows) console.log([r.email, r.source ?? "", r.created_at.toISOString(), r.invited_at?.toISOString() ?? ""].map(esc).join(","));
    } else if (cmd === "remove") {
      const emails = args.map(norm);
      if (!emails.length) throw new Error("Usage: remove <email...>");
      const gone = await sql`delete from waitlist where email in ${sql(emails)} returning email`;
      console.log(`Removed ${gone.length}.`);
    } else {
      console.log("Usage: npm run waitlist -- list | invite <email...> | invite --next <n> | export | remove <email...>");
      process.exitCode = 1;
    }
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
