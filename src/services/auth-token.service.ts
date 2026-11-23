import "server-only";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/security/crypto";

type Purpose = (typeof schema.authTokenPurpose.enumValues)[number];

export const TOKEN_TTL_MS: Record<Purpose, number> = {
  password_reset: 60 * 60 * 1000,
  email_verification: 48 * 60 * 60 * 1000,
};

/**
 * Issue a single-use token. Only its SHA-256 is stored; earlier unused tokens
 * of the same purpose are invalidated so only the newest link works.
 */
export async function issueToken(userId: string, purpose: Purpose, email: string | null = null): Promise<string> {
  const raw = randomToken(32);
  await db()
    .update(schema.authTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(schema.authTokens.userId, userId), eq(schema.authTokens.purpose, purpose), isNull(schema.authTokens.usedAt)));
  await db().insert(schema.authTokens).values({
    userId,
    purpose,
    email,
    tokenHash: sha256(raw),
    expiresAt: new Date(Date.now() + TOKEN_TTL_MS[purpose]),
  });
  return raw;
}

/** Atomically consume a token. Returns its owner, or null if unknown, used or expired. */
export async function consumeToken(raw: string, purpose: Purpose): Promise<{ userId: string; email: string | null } | null> {
  if (!raw || raw.length > 100) return null;
  const [row] = await db()
    .update(schema.authTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(schema.authTokens.tokenHash, sha256(raw)),
        eq(schema.authTokens.purpose, purpose),
        isNull(schema.authTokens.usedAt),
        gt(schema.authTokens.expiresAt, new Date()),
      ),
    )
    .returning({ userId: schema.authTokens.userId, email: schema.authTokens.email });
  return row ?? null;
}
