import "server-only";
import { removeFromWaitlist } from "./waitlist.service";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { RESERVED_USERNAMES, usernameSchema } from "@/schemas";
import type { User } from "@/lib/db/schema";
import { ensurePortfolio } from "./portfolio.service";
import { ApiError } from "@/lib/http";
import { invalidatePublicPortfolio } from "@/lib/cache";

/** Turn any string into a valid username candidate. */
export function usernameCandidate(input: string): string {
  let base = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 30);
  if (base.length < 3) base = `dev-${base || "user"}`.replace(/-$/, "");
  if (RESERVED_USERNAMES.has(base)) base = `${base}-dev`;
  return base;
}

export async function isUsernameAvailable(username: string, exceptUserId?: string): Promise<boolean> {
  const rows = await db()
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(sql`lower(${schema.users.username}) = lower(${username})`)
    .limit(1);
  if (rows.length && rows[0]!.id !== exceptUserId) return false;
  // Recently released names stay reserved for their previous owner.
  const [reserved] = await db()
    .select({ userId: schema.usernameHistory.userId, changedAt: schema.usernameHistory.changedAt })
    .from(schema.usernameHistory)
    .where(sql`lower(${schema.usernameHistory.username}) = lower(${username})`);
  if (reserved && reserved.userId !== exceptUserId && reserved.changedAt.getTime() > Date.now() - 30 * 24 * 60 * 60 * 1000) return false;
  return true;
}

export async function generateUniqueUsername(seed: string): Promise<string> {
  const base = usernameCandidate(seed);
  for (let i = 0; i < 50; i++) {
    const candidate = i === 0 ? base : `${base.slice(0, 34)}-${i + 1}`;
    if (usernameSchema.safeParse(candidate).success && (await isUsernameAvailable(candidate))) return candidate;
  }
  return `${base.slice(0, 28)}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function findUserByEmail(email: string): Promise<User | null> {
  const [user] = await db()
    .select()
    .from(schema.users)
    .where(sql`lower(${schema.users.email}) = lower(${email})`)
    .limit(1);
  return user ?? null;
}

export async function createUserWithPassword(input: { name: string; email: string; password: string }): Promise<User> {
  if (await findUserByEmail(input.email)) {
    throw new ApiError(409, "email_taken", "An account with this email already exists. Try signing in.");
  }
  const username = await generateUniqueUsername(input.email.split("@")[0] ?? input.name);
  const [user] = await db()
    .insert(schema.users)
    .values({ name: input.name, email: input.email, passwordHash: await hashPassword(input.password), username })
    .returning();
  await ensurePortfolio(user!.id);
  return user!;
}

/** Constant-ish time: always runs a hash comparison to avoid user enumeration by timing. */
const DUMMY_HASH = "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA$" + "A".repeat(86);
export async function authenticate(email: string, password: string): Promise<User | null> {
  const user = await findUserByEmail(email);
  const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH).catch(() => false);
  return user && user.passwordHash && ok ? user : null;
}

export async function getUserById(id: string): Promise<User | null> {
  const [user] = await db().select().from(schema.users).where(eq(schema.users.id, id));
  return user ?? null;
}

export async function deleteAccount(userId: string): Promise<void> {
  const user = await getUserById(userId);
  // Every user-owned table cascades from users.
  await db().delete(schema.users).where(eq(schema.users.id, userId));
  if (user) await invalidatePublicPortfolio(userId, [user.username]);
  await removeFromWaitlist(user?.email);
}
