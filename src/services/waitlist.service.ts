import "server-only";
import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { ApiError } from "@/lib/http";
import { signupMode } from "@/config/launch";

const norm = (email: string) => email.trim().toLowerCase();

/**
 * Add an email to the waitlist. Idempotent, and the caller always gets the same
 * answer, so the endpoint can't be used to test whether an address is listed.
 */
export async function joinWaitlist(email: string, source?: string): Promise<void> {
  await db()
    .insert(schema.waitlist)
    .values({ email: norm(email), source: source ?? null })
    .onConflictDoNothing({ target: schema.waitlist.email });
}

export async function isInvited(email: string | null | undefined): Promise<boolean> {
  if (!email) return false;
  const [row] = await db()
    .select({ id: schema.waitlist.id })
    .from(schema.waitlist)
    .where(and(eq(schema.waitlist.email, norm(email)), isNotNull(schema.waitlist.invitedAt)));
  return Boolean(row);
}

/** In waitlist mode, may this email create a new account? Always true in open mode. */
export async function canCreateAccount(email: string | null | undefined): Promise<boolean> {
  return signupMode() === "open" || (await isInvited(email));
}

export async function assertSignupAllowed(email: string): Promise<void> {
  if (!(await canCreateAccount(email))) {
    throw new ApiError(403, "waitlist_only", "Buildfolio is invite-only during early access. Join the waitlist and we'll email you when your invite is ready.");
  }
}

/** Mark emails as invited (adding them to the list if needed). Returns how many were newly invited. */
export async function inviteEmails(emails: string[]): Promise<number> {
  const list = [...new Set(emails.map(norm).filter(Boolean))];
  if (!list.length) return 0;
  await db().insert(schema.waitlist).values(list.map((email) => ({ email }))).onConflictDoNothing({ target: schema.waitlist.email });
  const rows = await db()
    .update(schema.waitlist)
    .set({ invitedAt: sql`now()` })
    .where(and(inArray(schema.waitlist.email, list), sql`${schema.waitlist.invitedAt} is null`))
    .returning({ id: schema.waitlist.id });
  return rows.length;
}

/** Forget an address (account deletion, or a removal request). */
export async function removeFromWaitlist(email: string | null | undefined): Promise<void> {
  if (email) await db().delete(schema.waitlist).where(eq(schema.waitlist.email, norm(email)));
}
