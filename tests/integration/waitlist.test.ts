import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setupTestDb, resetTables } from "../helpers/db";
import { schema } from "@/lib/db";
import { assertSignupAllowed, canCreateAccount, inviteEmails, isInvited, joinWaitlist } from "@/services/waitlist.service";
import { connectGitHubAccount, WaitlistOnlyError } from "@/services/github.service";
import { createUserWithPassword, deleteAccount } from "@/services/user.service";
import { waitlistSchema } from "@/schemas";
import type { Database } from "@/lib/db/types";

let db: Database;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await setupTestDb()));
afterAll(async () => close());
beforeEach(async () => resetTables(db));
afterEach(() => { delete process.env.SIGNUP_MODE; });

const github = (id: number, email: string | null) => ({
  token: { accessToken: "gho_x", scopes: [], expiresAt: null },
  profile: { id, login: `user${id}`, name: null, email: null, avatar_url: "", bio: null, blog: null, location: null, html_url: "" },
  email,
  currentUserId: null,
});

describe("waitlist", () => {
  it("stores each address once, lower-cased, keeping the first referral tag", async () => {
    await joinWaitlist("Ada@Example.com", "x");
    await joinWaitlist("ada@example.com", "linkedin");
    const rows = await db.select().from(schema.waitlist);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ email: "ada@example.com", source: "x", invitedAt: null });
  });

  it("invites listed and unlisted addresses, once", async () => {
    await joinWaitlist("ada@example.com");
    expect(await inviteEmails(["ADA@example.com", "grace@example.com"])).toBe(2);
    expect(await inviteEmails(["ada@example.com"])).toBe(0);
    expect(await isInvited("Grace@example.com")).toBe(true);
    expect(await isInvited("linus@example.com")).toBe(false);
  });

  it("validates input and drops a malformed referral tag instead of failing", () => {
    expect(waitlistSchema.safeParse({ email: "not-an-email" }).success).toBe(false);
    const parsed = waitlistSchema.parse({ email: "ada@example.com", source: "<script>" });
    expect(parsed.source).toBeUndefined();
    expect(waitlistSchema.parse({ email: "ada@example.com", source: "LinkedIn" }).source).toBe("linkedin");
  });
});

describe("signup gate", () => {
  it("lets anyone sign up in open mode", async () => {
    expect(await canCreateAccount("anyone@example.com")).toBe(true);
    await expect(assertSignupAllowed("anyone@example.com")).resolves.toBeUndefined();
  });

  it("in waitlist mode, only invited emails can create accounts, by email or GitHub", async () => {
    process.env.SIGNUP_MODE = "waitlist";
    await joinWaitlist("waiting@example.com");
    await expect(assertSignupAllowed("waiting@example.com")).rejects.toMatchObject({ status: 403, code: "waitlist_only" });
    await expect(connectGitHubAccount(github(1, "waiting@example.com"))).rejects.toBeInstanceOf(WaitlistOnlyError);
    await expect(connectGitHubAccount(github(2, null))).rejects.toBeInstanceOf(WaitlistOnlyError);

    await inviteEmails(["waiting@example.com"]);
    await expect(assertSignupAllowed("Waiting@example.com")).resolves.toBeUndefined();
    const { user, isNewUser } = await connectGitHubAccount(github(1, "waiting@example.com"));
    expect(isNewUser).toBe(true);
    expect(user.email).toBe("waiting@example.com");
  });

  it("never blocks existing accounts from signing in with GitHub", async () => {
    const existing = await createUserWithPassword({ name: "A", email: "ada@example.com", password: "password1234" });
    process.env.SIGNUP_MODE = "waitlist";
    const { user, isNewUser } = await connectGitHubAccount(github(3, "ada@example.com"));
    expect(isNewUser).toBe(false);
    expect(user.id).toBe(existing.id);
  });

  it("deleting an account also forgets its waitlist entry", async () => {
    await inviteEmails(["ada@example.com"]);
    const user = await createUserWithPassword({ name: "A", email: "ada@example.com", password: "password1234" });
    await deleteAccount(user.id);
    expect(await db.select().from(schema.waitlist)).toHaveLength(0);
  });
});
