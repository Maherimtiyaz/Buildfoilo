import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { setupTestDb, resetTables } from "../helpers/db";
import { mockGitHub } from "../helpers/github-mock";
import { schema } from "@/lib/db";
import { createUserWithPassword } from "@/services/user.service";
import { connectGitHubAccount } from "@/services/github.service";
import { syncRepositories, listRepositories } from "@/services/repository.service";
import { RetryableJobError } from "@/services/job.service";
import type { Database } from "@/lib/db/types";

let db: Database;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await setupTestDb()));
afterAll(async () => close());
beforeEach(async () => {
  await resetTables(db);
  vi.unstubAllGlobals();
});

const repo = (id: number, name: string, extra: Record<string, unknown> = {}) => ({
  id, name, full_name: `octo/${name}`, description: `${name} desc`, html_url: `https://github.com/octo/${name}`, homepage: "",
  private: false, visibility: "public", fork: false, archived: false, language: "TypeScript", topics: ["web"],
  stargazers_count: id, forks_count: 0, created_at: "2025-01-01T00:00:00Z", updated_at: "2026-10-01T00:00:00Z",
  pushed_at: "2026-10-01T00:00:00Z", default_branch: "main", license: { spdx_id: "MIT", name: "MIT License" }, owner: { login: "octo" }, ...extra,
});

async function userWithGitHub() {
  const user = await createUserWithPassword({ name: "Octo", email: "octo@example.com", password: "password1234" });
  await connectGitHubAccount({
    token: { accessToken: "gho_test", scopes: ["read:user", "user:email"], expiresAt: null },
    profile: { id: 42, login: "octo", name: "Octo Cat", email: null, avatar_url: "https://avatars.githubusercontent.com/u/42", bio: null, blog: null, location: null, html_url: "" },
    email: "octo@example.com",
    currentUserId: user.id,
  });
  return user;
}

describe("GitHub synchronisation", () => {
  it("paginates, stores metadata/README/languages/releases, and skips unchanged repos on re-sync", async () => {
    const user = await userWithGitHub();
    const gh = mockGitHub([
      { match: /^\/user\/repos\?.*page=2/, body: [repo(2, "beta")] },
      { match: /^\/user\/repos\?/, body: [repo(1, "alpha")], headers: { link: '<https://api.github.com/user/repos?affiliation=owner&page=2>; rel="next"' } },
      { match: /\/languages$/, body: { TypeScript: 1000, CSS: 10 } },
      { match: /\/repos\/octo\/alpha\/readme$/, body: "# Alpha\n\nAn app. token ghp_" + "a".repeat(36) },
      { match: /\/releases\?/, body: [{ id: 9, tag_name: "v1.0.0", name: "One", body: "- feat: x", prerelease: false, draft: false, published_at: "2026-09-01T00:00:00Z", html_url: "https://github.com/x" }] },
    ]);

    const result = await syncRepositories(user.id);
    expect(result).toEqual({ total: 2, detailed: 2 });
    const repos = await listRepositories(user.id);
    expect(repos.map((r) => r.name).sort()).toEqual(["alpha", "beta"]);
    const alpha = repos.find((r) => r.name === "alpha")!;
    expect(alpha.languages).toEqual({ TypeScript: 1000, CSS: 10 });
    expect(alpha.readme).toContain("An app.");
    expect(alpha.readme).not.toContain("ghp_aaaa"); // secrets redacted at rest
    const beta = repos.find((r) => r.name === "beta")!;
    expect(beta.readme).toBeNull(); // missing README handled
    expect(await db.select().from(schema.releases)).toHaveLength(2);
    // Only api.github.com was contacted
    expect(gh.calls.every((c) => c.startsWith("https://api.github.com/"))).toBe(true);

    gh.calls.length = 0;
    const again = await syncRepositories(user.id);
    expect(again.detailed).toBe(0);
    expect(gh.calls.filter((c) => c.includes("/readme"))).toHaveLength(0);
  });

  it("turns GitHub rate limits into retryable job errors", async () => {
    const user = await userWithGitHub();
    mockGitHub([
      { match: /^\/user\/repos/, status: 403, body: { message: "API rate limit exceeded" }, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(Math.floor(Date.now() / 1000) + 3600) } },
    ]);
    await expect(syncRepositories(user.id)).rejects.toBeInstanceOf(RetryableJobError);
  });

  it("stores the token encrypted, never in plaintext", async () => {
    const user = await userWithGitHub();
    const [account] = await db.select().from(schema.githubAccounts).where(eq(schema.githubAccounts.userId, user.id));
    expect(account!.accessTokenEncrypted).not.toContain("gho_test");
    expect(account!.privateReposAuthorized).toBe(false);
  });
});
