import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { setupTestDb, resetTables } from "../helpers/db";
import { schema } from "@/lib/db";
import { createUserWithPassword } from "@/services/user.service";
import { createJob, claimJob, listRecentJobs } from "@/services/job.service";
import { importDemoRepositories } from "@/services/repository.service";
import { importRepositoriesAsProjects, setProjectPublished, updateProject } from "@/services/project.service";
import { setPortfolioPublished } from "@/services/portfolio.service";
import { countPublicUrls, listPublicUrls } from "@/services/public-portfolio.service";
import type { Database } from "@/lib/db/types";

let db: Database;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await setupTestDb()));
afterAll(async () => close());
beforeEach(async () => resetTables(db));

describe("S1: job polling", () => {
  it("doesn't touch running jobs and only fails ones stuck past the threshold", async () => {
    const user = await createUserWithPassword({ name: "J", email: "j@example.com", password: "password1234" });
    const { job: fresh } = await createJob({ userId: user.id, type: "sync_repositories", idempotencyKey: "a" });
    const { job: stuck } = await createJob({ userId: user.id, type: "aggregate_contributions", idempotencyKey: "b" });
    await claimJob(fresh.id);
    await claimJob(stuck.id);

    let jobs = await listRecentJobs(user.id);
    expect(jobs.every((j) => j.status === "processing")).toBe(true);

    await db.update(schema.jobs).set({ startedAt: new Date(Date.now() - 20 * 60_000) }).where(eq(schema.jobs.id, stuck.id));
    jobs = await listRecentJobs(user.id);
    expect(jobs.find((j) => j.id === stuck.id)?.status).toBe("failed");
    expect(jobs.find((j) => j.id === fresh.id)?.status).toBe("processing");
  });
});

describe("S2: sitemap queries", () => {
  it("lists only published, visible URLs in stable order with one query per page", async () => {
    const a = await createUserWithPassword({ name: "A", email: "a@example.com", password: "password1234" });
    const b = await createUserWithPassword({ name: "B", email: "b@example.com", password: "password1234" });
    await importDemoRepositories(a.id);
    const repos = await db.select().from(schema.repositories).where(eq(schema.repositories.userId, a.id));
    const projects = await importRepositoriesAsProjects(a.id, repos.map((r) => r.id));
    await setPortfolioPublished(a.id, true);
    await setProjectPublished(a.id, projects[0]!.id, true);
    await setProjectPublished(a.id, projects[1]!.id, true);
    await updateProject(a.id, projects[1]!.id, { hidden: true });
    void b; // b's portfolio stays unpublished

    expect(await countPublicUrls()).toBe(2); // portfolio + one visible project
    const urls = await listPublicUrls(0, 100);
    expect(urls.map((u) => [u.username, u.slug])).toEqual([[a.username, null], [a.username, projects[0]!.slug]]);
    expect(urls[0]!.updatedAt).toBeInstanceOf(Date);
    expect(await listPublicUrls(1, 1)).toHaveLength(1);
  });
});

import { getUserById, isUsernameAvailable } from "@/services/user.service";
import { resolveFormerUsername, updatePortfolio } from "@/services/portfolio.service";

describe("S7: username history", () => {
  it("redirects old names, reserves them for 30 days, and lets the owner reclaim them", async () => {
    const ada = await createUserWithPassword({ name: "Ada", email: "ada@example.com", password: "password1234" });
    const other = await createUserWithPassword({ name: "O", email: "o@example.com", password: "password1234" });
    const oldName = ada.username;

    await updatePortfolio(ada, { username: "ada-new" });
    expect(await resolveFormerUsername(oldName)).toBe("ada-new");
    expect(await resolveFormerUsername("ada-new")).toBeNull(); // current names never redirect

    // Reserved for others for 30 days.
    expect(await isUsernameAvailable(oldName, other.id)).toBe(false);
    await expect(updatePortfolio(other, { username: oldName })).rejects.toMatchObject({ code: "username_taken" });

    // A second rename keeps both old names pointing to the latest one.
    const renamed = (await getUserById(ada.id))!;
    await updatePortfolio(renamed, { username: "ada-final" });
    expect(await resolveFormerUsername(oldName)).toBe("ada-final");
    expect(await resolveFormerUsername("ada-new")).toBe("ada-final");

    // The owner can take an old name back; it stops being "history".
    await updatePortfolio((await getUserById(ada.id))!, { username: oldName });
    expect(await resolveFormerUsername(oldName)).toBeNull();
    expect(await resolveFormerUsername("ada-final")).toBe(oldName);

    // After the reservation window, someone else may claim a released name.
    await db.update(schema.usernameHistory).set({ changedAt: new Date(Date.now() - 31 * 86400_000) });
    expect(await isUsernameAvailable("ada-final", other.id)).toBe(true);
    await updatePortfolio(other, { username: "ada-final" });
    expect(await resolveFormerUsername("ada-final")).toBeNull();
  });
});

import { __resetEnvForTests } from "@/lib/env";
import { connectGitHubAccount, getClientForUser, reencryptAllTokens } from "@/services/github.service";

describe("S5: key rotation end to end", () => {
  it("re-encrypts stored GitHub tokens lazily on use and in bulk", async () => {
    const keyA = process.env.ENCRYPTION_KEY!;
    const keyB = Buffer.alloc(32, 11).toString("base64");
    const u1 = await createUserWithPassword({ name: "K1", email: "k1@example.com", password: "password1234" });
    const u2 = await createUserWithPassword({ name: "K2", email: "k2@example.com", password: "password1234" });
    for (const [i, u] of [u1, u2].entries()) {
      await connectGitHubAccount({
        token: { accessToken: `gho_${i}`, scopes: [], expiresAt: null },
        profile: { id: 500 + i, login: `k${i}`, name: null, email: null, avatar_url: "", bio: null, blog: null, location: null, html_url: "" },
        email: null,
        currentUserId: u.id,
      });
    }
    const kidOf = async (userId: string) => (await db.select().from(schema.githubAccounts).where(eq(schema.githubAccounts.userId, userId)))[0]!.accessTokenEncrypted.split(".")[1];
    const oldKid = await kidOf(u1.id);

    process.env.ENCRYPTION_KEY = keyB;
    process.env.ENCRYPTION_KEYS_PREVIOUS = keyA;
    __resetEnvForTests();
    try {
      expect(await getClientForUser(u1.id)).not.toBeNull(); // lazy path
      expect(await kidOf(u1.id)).not.toBe(oldKid);
      expect(await kidOf(u2.id)).toBe(oldKid);
      expect(await reencryptAllTokens()).toBe(1); // bulk path picks up the rest
      expect(await kidOf(u2.id)).not.toBe(oldKid);
      expect(await reencryptAllTokens()).toBe(0);
    } finally {
      process.env.ENCRYPTION_KEY = keyA;
      delete process.env.ENCRYPTION_KEYS_PREVIOUS;
      __resetEnvForTests();
    }
  });
});

import { getAnalyticsSummary, rollupAnalytics } from "@/services/analytics.service";

describe("S8: analytics rollups", () => {
  it("rolls old events into daily counts without changing any summary", async () => {
    const user = await createUserWithPassword({ name: "An", email: "an@example.com", password: "password1234" });
    await importDemoRepositories(user.id);
    const repos = await db.select().from(schema.repositories).where(eq(schema.repositories.userId, user.id));
    const [project] = await importRepositoriesAsProjects(user.id, [repos[0]!.id]);
    const portfolio = await setPortfolioPublished(user.id, true);
    const daysAgo = (d: number) => new Date(Date.now() - d * 86400_000);
    const ev = (d: number, type: "portfolio_view" | "project_view", referrerHost: string | null = null) => ({
      portfolioId: portfolio.id,
      projectId: type === "project_view" ? project!.id : null,
      eventType: type,
      referrerHost,
      occurredAt: daysAgo(d),
    });
    await db.insert(schema.analyticsEvents).values([
      ev(200, "portfolio_view", "news.ycombinator.com"),
      ev(200, "portfolio_view", "news.ycombinator.com"),
      ev(200, "project_view"),
      ev(150, "portfolio_view"),
      ev(5, "portfolio_view", "news.ycombinator.com"),
      ev(5, "project_view", "linkedin.com"),
    ]);

    const before = await getAnalyticsSummary(user.id, "all");
    const recentBefore = await getAnalyticsSummary(user.id, "30d");
    expect(before).toMatchObject({ portfolioViews: 4, projectViews: 2 });

    const { rolledUp } = await rollupAnalytics();
    expect(rolledUp).toBe(4); // the 200- and 150-day-old events
    expect(await db.select().from(schema.analyticsEvents)).toHaveLength(2);
    expect(await getAnalyticsSummary(user.id, "all")).toEqual(before);
    expect(await getAnalyticsSummary(user.id, "30d")).toEqual(recentBefore);
    expect(before!.referrers[0]).toEqual({ host: "news.ycombinator.com", n: 3 });

    // Idempotent, and later rollups merge into existing buckets.
    await rollupAnalytics();
    await db.insert(schema.analyticsEvents).values([ev(200, "portfolio_view", "news.ycombinator.com")]);
    await rollupAnalytics();
    const after = await getAnalyticsSummary(user.id, "all");
    expect(after).toMatchObject({ portfolioViews: 5, projectViews: 2 });
    expect(after!.referrers[0]).toEqual({ host: "news.ycombinator.com", n: 4 });
  });
});

import { existsSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { saveUpload, deleteOrphanedUploads } from "@/services/upload.service";

describe("S4: orphaned upload cleanup", () => {
  it("deletes unreferenced uploads after the grace period and keeps used ones", async () => {
    const user = await createUserWithPassword({ name: "Up", email: "up@example.com", password: "password1234" });
    const png = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#7c5cff" } }).png().toBuffer();
    const avatarUrl = await saveUpload(user.id, png, "avatar");
    const screenshotUrl = await saveUpload(user.id, png, "screenshot");
    const orphanUrl = await saveUpload(user.id, png, "screenshot");
    const freshOrphanUrl = await saveUpload(user.id, png, "screenshot");
    const file = (url: string) => path.join(process.cwd(), "public", url);
    expect(avatarUrl.endsWith(".webp")).toBe(true);

    await db.update(schema.users).set({ avatarUrl }).where(eq(schema.users.id, user.id));
    await importDemoRepositories(user.id);
    const repos = await db.select().from(schema.repositories).where(eq(schema.repositories.userId, user.id));
    const [project] = await importRepositoriesAsProjects(user.id, [repos[0]!.id]);
    await db.update(schema.projects).set({ screenshots: [{ url: screenshotUrl, alt: "" }] }).where(eq(schema.projects.id, project!.id));
    // Everything except the fresh orphan is past the 24h grace period.
    await db.update(schema.uploads).set({ createdAt: new Date(Date.now() - 2 * 86400_000) }).where(sql`url <> ${freshOrphanUrl}`);

    expect(await deleteOrphanedUploads()).toBe(1);
    expect(existsSync(file(orphanUrl))).toBe(false);
    for (const kept of [avatarUrl, screenshotUrl, freshOrphanUrl]) expect(existsSync(file(kept))).toBe(true);
    expect((await db.select().from(schema.uploads)).map((u) => u.url).sort()).toEqual([avatarUrl, screenshotUrl, freshOrphanUrl].sort());

    // Clean up test files.
    const { rm } = await import("node:fs/promises");
    await rm(path.join(process.cwd(), "public", "uploads", user.id), { recursive: true, force: true });
  });
});
