import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { and, eq, gt, lt, ne } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/security/crypto";
import { env } from "@/lib/env";
import type { User } from "@/lib/db/schema";

export const SESSION_COOKIE = "bf_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const LAST_SEEN_RESOLUTION_MS = 10 * 60 * 1000;

function cookieOptions(expires: Date) {
  return {
    httpOnly: true,
    secure: env().NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    expires,
  };
}

/**
 * Creates a DB-backed session and sets the opaque token cookie. Any session
 * the browser already held is destroyed first (rotation on login), and the
 * user's expired sessions are purged.
 */
export async function createSession(userId: string): Promise<void> {
  const jar = await cookies();
  const previous = jar.get(SESSION_COOKIE)?.value;
  if (previous) await db().delete(schema.sessions).where(eq(schema.sessions.tokenHash, sha256(previous)));
  await db().delete(schema.sessions).where(and(eq(schema.sessions.userId, userId), lt(schema.sessions.expiresAt, new Date())));

  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const userAgent = (await headers()).get("user-agent")?.slice(0, 300) ?? null;
  await db().insert(schema.sessions).values({ userId, tokenHash: sha256(token), expiresAt, userAgent });
  jar.set(SESSION_COOKIE, token, cookieOptions(expiresAt));
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await db().delete(schema.sessions).where(eq(schema.sessions.tokenHash, sha256(token)));
  }
  jar.delete(SESSION_COOKIE);
}

/** The current session (memoised per request). Touches last_seen_at at most every 10 minutes. */
export const getCurrentSession = cache(async (): Promise<{ user: User; sessionId: string } | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const rows = await db()
    .select({ user: schema.users, sessionId: schema.sessions.id, lastSeenAt: schema.sessions.lastSeenAt })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.tokenHash, sha256(token)), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  if (Date.now() - row.lastSeenAt.getTime() > LAST_SEEN_RESOLUTION_MS) {
    await db().update(schema.sessions).set({ lastSeenAt: new Date() }).where(eq(schema.sessions.id, row.sessionId));
  }
  return { user: row.user, sessionId: row.sessionId };
});

/** Resolves the signed-in user for this request (memoised per request). */
export async function getCurrentUser(): Promise<User | null> {
  return (await getCurrentSession())?.user ?? null;
}

/** For server components/pages: redirect to /login when signed out. */
export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/* ---------------------------------------------------------- management */

export async function listSessions(userId: string) {
  return db()
    .select({ id: schema.sessions.id, userAgent: schema.sessions.userAgent, createdAt: schema.sessions.createdAt, lastSeenAt: schema.sessions.lastSeenAt, expiresAt: schema.sessions.expiresAt })
    .from(schema.sessions)
    .where(and(eq(schema.sessions.userId, userId), gt(schema.sessions.expiresAt, new Date())));
}

export async function revokeSession(userId: string, sessionId: string): Promise<boolean> {
  const rows = await db()
    .delete(schema.sessions)
    .where(and(eq(schema.sessions.userId, userId), eq(schema.sessions.id, sessionId)))
    .returning({ id: schema.sessions.id });
  return rows.length > 0;
}

/** Sign out every session except `keepSessionId` (or all of them when omitted). */
export async function revokeOtherSessions(userId: string, keepSessionId?: string): Promise<number> {
  const rows = await db()
    .delete(schema.sessions)
    .where(and(eq(schema.sessions.userId, userId), keepSessionId ? ne(schema.sessions.id, keepSessionId) : undefined))
    .returning({ id: schema.sessions.id });
  return rows.length;
}
