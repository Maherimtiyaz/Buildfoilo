import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { setupTestDb, resetTables } from "../helpers/db";
import { schema } from "@/lib/db";
import { claimJob, createJob, runJobAttempt, RetryableJobError, cancelJob, MAX_ATTEMPTS, type JobHandler } from "@/services/job.service";
import { createUserWithPassword, deleteAccount, authenticate } from "@/services/user.service";
import { importDemoRepositories } from "@/services/repository.service";
import { importRepositoriesAsProjects, setProjectPublished, updateProject } from "@/services/project.service";
import { setPortfolioPublished, updatePortfolio } from "@/services/portfolio.service";
import { getPublicPortfolio, getPublicProject } from "@/services/public-portfolio.service";
import { recordView, getAnalyticsSummary } from "@/services/analytics.service";
import type { Database } from "@/lib/db/types";
import type { JobType } from "@/lib/db/schema";

let db: Database;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await setupTestDb()));
afterAll(async () => close());
beforeEach(async () => resetTables(db));

const handlers = (h: JobHandler) => ({ sync_repositories: h, analyze_repository: h, aggregate_contributions: h, generate_release_notes: h }) as Record<JobType, JobHandler>;

describe("background jobs", () => {
  it("deduplicates active jobs and lets only one worker claim a job", async () => {
    const user = await createUserWithPassword({ name: "A", email: "a@example.com", password: "password1234" });
    const a = await createJob({ userId: user.id, type: "sync_repositories", idempotencyKey: "sync:x" });
    const b = await createJob({ userId: user.id, type: "sync_repositories", idempotencyKey: "sync:x" });
    expect(a.created).toBe(true);
    expect(b.created).toBe(false);
    expect(b.job.id).toBe(a.job.id);

    expect(await claimJob(a.job.id)).not.toBeNull();
    expect(await claimJob(a.job.id)).toBeNull();
  });

  it("retries retryable failures up to MAX_ATTEMPTS, then fails", async () => {
    const user = await createUserWithPassword({ name: "A", email: "a@example.com", password: "password1234" });
    const { job } = await createJob({ userId: user.id, type: "sync_repositories", idempotencyKey: "k" });
    const failing = handlers(async () => {
      throw new RetryableJobError("rate limited");
    });
    for (let i = 1; i < MAX_ATTEMPTS; i++) expect(await runJobAttempt(job.id, failing)).toMatchObject({ status: "pending", retry: true });
    expect(await runJobAttempt(job.id, failing)).toMatchObject({ status: "failed", retry: false });
    // A new job with the same key is allowed once the old one is terminal.
    expect((await createJob({ userId: user.id, type: "sync_repositories", idempotencyKey: "k" })).created).toBe(true);
  });

  it("records progress and supports cancellation", async () => {
    const user = await createUserWithPassword({ name: "A", email: "a@example.com", password: "password1234" });
    const { job } = await createJob({ userId: user.id, type: "sync_repositories", idempotencyKey: "c" });
    const outcome = await runJobAttempt(
      job.id,
      handlers(async (ctx) => {
        await ctx.progress(50, "halfway");
        await cancelJob(user.id, ctx.job.id);
        await ctx.checkCancelled();
      }),
    );
    expect(outcome.status).toBe("cancelled");
    const [row] = await db.select().from(schema.jobs).where(eq(schema.jobs.id, job.id));
    expect(row).toMatchObject({ status: "cancelled", progress: 50 });
  });
});

describe("users & persistence", () => {
  it("authenticates, enforces case-insensitive unique emails and cascades deletes", async () => {
    const user = await createUserWithPassword({ name: "A", email: "Ada@Example.com", password: "password1234" });
    expect(await authenticate("ada@example.com", "password1234")).not.toBeNull();
    expect(await authenticate("ada@example.com", "wrong-password")).toBeNull();
    await expect(createUserWithPassword({ name: "B", email: "ada@example.com", password: "password1234" })).rejects.toThrow(/already exists/);
    await importDemoRepositories(user.id);
    await deleteAccount(user.id);
    expect(await db.select().from(schema.repositories)).toHaveLength(0);
    expect(await db.select().from(schema.portfolios)).toHaveLength(0);
  });
});

describe("portfolio publishing", () => {
  it("exposes only published portfolios and published, non-hidden projects", async () => {
    const owner = await createUserWithPassword({ name: "Ada", email: "ada@example.com", password: "password1234" });
    await importDemoRepositories(owner.id);
    const repos = await db.select().from(schema.repositories).where(eq(schema.repositories.userId, owner.id));
    const projects = await importRepositoriesAsProjects(owner.id, repos.map((r) => r.id));
    expect(projects).toHaveLength(3);

    // Unpublished: anonymous visitors get nothing, the owner can preview.
    expect(await getPublicPortfolio(owner.username, null)).toBeNull();
    expect((await getPublicPortfolio(owner.username, owner.id))?.isOwner).toBe(true);

    await updatePortfolio(owner, { headline: "Engineer", accentColor: "#10b981", theme: "light" });
    await setPortfolioPublished(owner.id, true);
    await setProjectPublished(owner.id, projects[0]!.id, true);
    await setProjectPublished(owner.id, projects[1]!.id, true);
    await updateProject(owner.id, projects[1]!.id, { hidden: true });

    const pub = (await getPublicPortfolio(owner.username, null))!;
    expect(pub.user.headline).toBe("Engineer");
    expect(pub.portfolio.theme).toBe("light");
    expect(pub.projects.map((p) => p.id)).toEqual([projects[0]!.id]);
    expect(pub.projects[0]!.isDemo).toBe(true);
    expect("passwordHash" in pub.user).toBe(false);
    expect("email" in pub.user).toBe(false);

    expect(await getPublicProject(owner.username, projects[1]!.slug, null)).toBeNull(); // hidden
    expect(await getPublicProject(owner.username, projects[2]!.slug, null)).toBeNull(); // unpublished
    expect((await getPublicProject(owner.username, projects[0]!.slug, null))?.project.id).toBe(projects[0]!.id);
  });

  it("rejects taken usernames and records privacy-friendly analytics", async () => {
    const a = await createUserWithPassword({ name: "A", email: "a@example.com", password: "password1234" });
    const b = await createUserWithPassword({ name: "B", email: "b@example.com", password: "password1234" });
    await expect(updatePortfolio(b, { username: a.username.toUpperCase() })).rejects.toThrow(/taken/);

    expect(await recordView({ username: a.username, ownHost: "localhost" })).toBe(false); // unpublished
    await setPortfolioPublished(a.id, true);
    expect(await recordView({ username: a.username, referrer: "https://www.linkedin.com/feed/?x=secret", ownHost: "localhost" })).toBe(true);
    const summary = (await getAnalyticsSummary(a.id, "30d"))!;
    expect(summary.portfolioViews).toBe(1);
    expect(summary.referrers).toEqual([{ host: "www.linkedin.com", n: 1 }]); // hostname only
  });
});
