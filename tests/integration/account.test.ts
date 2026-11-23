import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { setupTestDb, resetTables } from "../helpers/db";
import { schema } from "@/lib/db";
import { __captureEmailsForTests, type Email } from "@/lib/email";
import { authenticate, createUserWithPassword, getUserById } from "@/services/user.service";
import { connectGitHubAccount } from "@/services/github.service";
import { exportUserData, requestPasswordReset, resetPassword, sendVerificationEmail, verifyEmail } from "@/services/account.service";
import { importDemoRepositories } from "@/services/repository.service";
import { importRepositoriesAsProjects } from "@/services/project.service";
import type { Database } from "@/lib/db/types";

let db: Database;
let close: () => Promise<void>;
let outbox: Email[];
beforeAll(async () => ({ db, close } = await setupTestDb()));
afterAll(async () => close());
beforeEach(async () => {
  await resetTables(db);
  outbox = __captureEmailsForTests();
});

const tokenFrom = (email: Email) => decodeURIComponent(email.text.match(/token=([^\s&]+)/)![1]!);

describe("password reset", () => {
  it("emails a single-use link, sets the new password and revokes every session", async () => {
    const user = await createUserWithPassword({ name: "A", email: "ada@example.com", password: "old-password-1" });
    await db.insert(schema.sessions).values({ userId: user.id, tokenHash: "s1", expiresAt: new Date(Date.now() + 86400_000) });

    await requestPasswordReset("ADA@example.com");
    expect(outbox).toHaveLength(1);
    expect(outbox[0]!.to).toBe("ada@example.com");
    expect(outbox[0]!.html).toContain("/reset-password?token=");
    const token = tokenFrom(outbox[0]!);

    expect(await resetPassword(token, "new-password-2")).not.toBeNull();
    expect(await authenticate("ada@example.com", "new-password-2")).not.toBeNull();
    expect(await authenticate("ada@example.com", "old-password-1")).toBeNull();
    expect(await db.select().from(schema.sessions).where(eq(schema.sessions.userId, user.id))).toHaveLength(0);
    expect(await resetPassword(token, "third-password-3")).toBeNull(); // single use

    const [stored] = await db.select().from(schema.authTokens);
    expect(stored!.tokenHash).not.toBe(token); // only the hash is stored
  });

  it("doesn't reveal whether an account exists and rejects expired or superseded links", async () => {
    await requestPasswordReset("nobody@example.com");
    expect(outbox).toHaveLength(0);

    await createUserWithPassword({ name: "A", email: "ada@example.com", password: "old-password-1" });
    await requestPasswordReset("ada@example.com");
    await requestPasswordReset("ada@example.com");
    const [first, second] = outbox.map(tokenFrom);
    expect(await resetPassword(first!, "new-password-2")).toBeNull(); // superseded by the newer link

    await db.update(schema.authTokens).set({ expiresAt: new Date(Date.now() - 1000) });
    expect(await resetPassword(second!, "new-password-2")).toBeNull(); // expired
  });

  it("never lets an unverified, password-less account set a password by email", async () => {
    await db.insert(schema.users).values({ username: "ghost", email: "ghost@example.com" });
    await requestPasswordReset("ghost@example.com");
    expect(outbox).toHaveLength(0);
  });
});

describe("email verification", () => {
  it("verifies the address the link was sent to, but not after the email changed", async () => {
    const user = await createUserWithPassword({ name: "A", email: "ada@example.com", password: "password1234" });
    await sendVerificationEmail(user);
    const token = tokenFrom(outbox[0]!);
    expect(await verifyEmail(token)).toBe(true);
    expect((await getUserById(user.id))!.emailVerifiedAt).not.toBeNull();
    expect(await verifyEmail(token)).toBe(false);

    const other = await createUserWithPassword({ name: "B", email: "b@example.com", password: "password1234" });
    await sendVerificationEmail(other);
    await db.update(schema.users).set({ email: "changed@example.com" }).where(eq(schema.users.id, other.id));
    expect(await verifyEmail(tokenFrom(outbox[1]!))).toBe(false);
  });

  it("treats GitHub-verified emails as verified", async () => {
    const { user } = await connectGitHubAccount({
      token: { accessToken: "gho_x", scopes: [], expiresAt: null },
      profile: { id: 7, login: "octo", name: null, email: null, avatar_url: "", bio: null, blog: null, location: null, html_url: "" },
      email: "octo@example.com",
      currentUserId: null,
    });
    expect(user.emailVerifiedAt).not.toBeNull();
    expect(await sendVerificationEmail(user)).toBeNull();
  });
});

describe("data export", () => {
  it("includes the user's content and excludes every credential", async () => {
    const user = await createUserWithPassword({ name: "A", email: "ada@example.com", password: "password1234" });
    await connectGitHubAccount({
      token: { accessToken: "gho_secret_token", scopes: ["read:user"], expiresAt: null },
      profile: { id: 8, login: "ada", name: null, email: null, avatar_url: "", bio: null, blog: null, location: null, html_url: "" },
      email: null,
      currentUserId: user.id,
    });
    await importDemoRepositories(user.id);
    const repos = await db.select().from(schema.repositories);
    await importRepositoriesAsProjects(user.id, repos.map((r) => r.id));

    const data = (await exportUserData(user.id))!;
    const json = JSON.stringify(data);
    expect(data.projects).toHaveLength(3);
    expect(data.githubAccount?.login).toBe("ada");
    expect(data.portfolio?.sections.length).toBeGreaterThan(0);
    expect(json).not.toContain("passwordHash");
    expect(json).not.toContain("scrypt$");
    expect(json).not.toContain("accessTokenEncrypted");
    expect(json).not.toContain("gho_secret_token");
  });
});
