import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { decryptSecret, encryptSecret, needsReencryption } from "@/lib/security/crypto";
import { GitHubClient } from "@/lib/github/client";
import { revokeGrant, type TokenResult } from "@/lib/github/oauth";
import type { GhEmail, GhUser } from "@/lib/github/types";
import type { User } from "@/lib/db/schema";
import { ensurePortfolio } from "./portfolio.service";
import { findUserByEmail, generateUniqueUsername, getUserById } from "./user.service";
import { canCreateAccount } from "./waitlist.service";

export class GitHubLinkError extends Error {}
/** Waitlist mode: this GitHub identity would create a new account for an email that isn't invited. */
export class WaitlistOnlyError extends Error {}

export async function getGitHubAccount(userId: string) {
  const [account] = await db().select().from(schema.githubAccounts).where(eq(schema.githubAccounts.userId, userId));
  return account ?? null;
}

/** A GitHub client authenticated as the user, or null if GitHub isn't connected. */
export async function getClientForUser(userId: string): Promise<GitHubClient | null> {
  const account = await getGitHubAccount(userId);
  if (!account) return null;
  const token = decryptSecret(account.accessTokenEncrypted);
  // Lazy key rotation: re-encrypt with the current key the first time an old envelope is used.
  if (needsReencryption(account.accessTokenEncrypted)) {
    await db()
      .update(schema.githubAccounts)
      .set({ accessTokenEncrypted: encryptSecret(token) })
      .where(eq(schema.githubAccounts.id, account.id));
  }
  return new GitHubClient(token);
}

/** Re-encrypt every stored token with the current key. Returns how many were rewritten. */
export async function reencryptAllTokens(): Promise<number> {
  const accounts = await db().select({ id: schema.githubAccounts.id, enc: schema.githubAccounts.accessTokenEncrypted }).from(schema.githubAccounts);
  let rewritten = 0;
  for (const a of accounts) {
    if (!needsReencryption(a.enc)) continue;
    await db().update(schema.githubAccounts).set({ accessTokenEncrypted: encryptSecret(decryptSecret(a.enc)) }).where(eq(schema.githubAccounts.id, a.id));
    rewritten++;
  }
  return rewritten;
}

export async function fetchGitHubIdentity(client: GitHubClient): Promise<{ profile: GhUser; email: string | null }> {
  const profile = await client.get<GhUser>("/user");
  if (!profile) throw new Error("Could not read GitHub profile");
  let email: string | null = null;
  const emails = await client.get<GhEmail[]>("/user/emails").catch(() => null);
  const primary = emails?.find((e) => e.primary && e.verified) ?? emails?.find((e) => e.verified);
  if (primary) email = primary.email.toLowerCase();
  return { profile, email };
}

/**
 * Link a GitHub identity to a Buildfolio account, creating the account if
 * needed. Matching order: already-linked GitHub id → signed-in user →
 * verified primary email → new account.
 */
export async function connectGitHubAccount(input: {
  token: TokenResult;
  profile: GhUser;
  email: string | null;
  currentUserId: string | null;
}): Promise<{ user: User; isNewUser: boolean }> {
  const { token, profile, email, currentUserId } = input;
  const [linked] = await db()
    .select()
    .from(schema.githubAccounts)
    .where(eq(schema.githubAccounts.githubId, profile.id));

  if (linked && currentUserId && linked.userId !== currentUserId) {
    throw new GitHubLinkError("This GitHub account is already connected to a different Buildfolio account.");
  }

  let user: User | null = null;
  let isNewUser = false;
  if (linked) user = await getUserById(linked.userId);
  if (!user && currentUserId) user = await getUserById(currentUserId);
  if (!user && email) user = await findUserByEmail(email);
  if (!user) {
    if (!(await canCreateAccount(email))) throw new WaitlistOnlyError("Not invited");
    const username = await generateUniqueUsername(profile.login);
    [user] = await db()
      .insert(schema.users)
      .values({
        name: profile.name ?? profile.login,
        email,
        username,
        avatarUrl: profile.avatar_url,
        bio: profile.bio,
        location: profile.location,
        githubUsername: profile.login,
        // GitHub only returns verified addresses here (see fetchGitHubIdentity).
        emailVerifiedAt: email ? new Date() : null,
      })
      .returning();
    isNewUser = true;
  }
  if (!user) throw new Error("Failed to create user");

  // Fill gaps in the profile from GitHub without overwriting user edits.
  const [updated] = await db()
    .update(schema.users)
    .set({
      githubUsername: profile.login,
      name: user.name ?? profile.name ?? profile.login,
      avatarUrl: user.avatarUrl ?? profile.avatar_url,
      bio: user.bio ?? profile.bio,
      location: user.location ?? profile.location,
      ...(email && user.email?.toLowerCase() === email && !user.emailVerifiedAt ? { emailVerifiedAt: new Date() } : {}),
    })
    .where(eq(schema.users.id, user.id))
    .returning();

  const values = {
    userId: user.id,
    githubId: profile.id,
    login: profile.login,
    accessTokenEncrypted: encryptSecret(token.accessToken),
    tokenExpiresAt: token.expiresAt,
    scopes: token.scopes,
    privateReposAuthorized: token.scopes.includes("repo"),
    connectedAt: new Date(),
  };
  await db()
    .insert(schema.githubAccounts)
    .values(values)
    .onConflictDoUpdate({ target: schema.githubAccounts.userId, set: values });

  await ensurePortfolio(user.id);
  return { user: updated ?? user, isNewUser };
}

/**
 * Disconnect GitHub: revoke the OAuth grant on GitHub (best effort) and delete
 * the stored token. Imported projects stay — they are the user's content.
 */
export async function disconnectGitHub(userId: string): Promise<{ revoked: boolean }> {
  const account = await getGitHubAccount(userId);
  if (!account) return { revoked: false };
  let revoked = false;
  try {
    revoked = await revokeGrant(decryptSecret(account.accessTokenEncrypted));
  } catch {
    revoked = false;
  }
  await db().delete(schema.githubAccounts).where(eq(schema.githubAccounts.userId, userId));
  return { revoked };
}
