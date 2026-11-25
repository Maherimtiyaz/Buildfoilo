import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { setupTestDb, resetTables } from "../helpers/db";
import { schema } from "@/lib/db";
import { createUserWithPassword } from "@/services/user.service";
import { connectGitHubAccount } from "@/services/github.service";
import { runDailyMaintenance, MAX_ACCOUNTS_PER_RUN } from "@/services/maintenance.service";
import { importDemoRepositories, isAnalysisStale, listRepositories } from "@/services/repository.service";
import { startAnalyses } from "@/services/analysis.service";
import { getProjectForUser, listProjects } from "@/services/project.service";
import { runJobAttempt } from "@/services/job.service";
import { JOB_HANDLERS } from "@/jobs/registry";
import type { Database } from "@/lib/db/types";

let db: Database;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await setupTestDb()));
afterAll(async () => close());
beforeEach(async () => resetTables(db));

async function connectedUser(n: number, lastSyncedAt: Date | null) {
  const user = await createUserWithPassword({ name: `U${n}`, email: `u${n}@example.com`, password: "password1234" });
  await connectGitHubAccount({
    token: { accessToken: `gho_${n}`, scopes: [], expiresAt: null },
    profile: { id: 1000 + n, login: `u${n}`, name: null, email: null, avatar_url: "", bio: null, blog: null, location: null, html_url: "" },
    email: null,
    currentUserId: user.id,
  });
  await db.update(schema.githubAccounts).set({ lastSyncedAt }).where(eq(schema.githubAccounts.userId, user.id));
  return user;
}

describe("daily maintenance", () => {
  it("queues syncs only for stale accounts, never duplicates, and purges expired data", async () => {
    const now = new Date();
    const stale = await connectedUser(1, new Date(now.getTime() - 2 * 86400_000));
    const never = await connectedUser(2, null);
    await connectedUser(3, new Date(now.getTime() - 3600_000)); // synced an hour ago
    await db.insert(schema.sessions).values([
      { userId: stale.id, tokenHash: "expired", expiresAt: new Date(now.getTime() - 1000) },
      { userId: stale.id, tokenHash: "live", expiresAt: new Date(now.getTime() + 86400_000) },
    ]);

    const first = await runDailyMaintenance(now);
    expect(first.queued.map((j) => j.userId).sort()).toEqual([stale.id, never.id].sort());
    expect(first.queued.every((j) => j.type === "sync_repositories")).toBe(true);
    expect(first.purged.sessions).toBe(1);
    expect(await db.select().from(schema.sessions)).toHaveLength(1);

    const second = await runDailyMaintenance(now); // jobs still pending → no duplicates
    expect(second.queued).toHaveLength(0);
    expect(MAX_ACCOUNTS_PER_RUN).toBeGreaterThan(0);
  });
});

describe("stale analysis detection", () => {
  it("flags projects whose repository was pushed after the last analysis", async () => {
    expect(isAnalysisStale(new Date("2026-01-02"), new Date("2026-01-01"))).toBe(true);
    expect(isAnalysisStale(new Date("2026-01-01T00:00:30Z"), new Date("2026-01-01T00:00:00Z"))).toBe(false); // within skew
    expect(isAnalysisStale(null, new Date())).toBe(false);

    const user = await createUserWithPassword({ name: "A", email: "a@example.com", password: "password1234" });
    await importDemoRepositories(user.id);
    const [repo] = await db.select().from(schema.repositories).where(eq(schema.repositories.name, "sample-cli-notes"));
    const [started] = await startAnalyses(user, [repo!.id]);
    await runJobAttempt(started!.jobId, JOB_HANDLERS);

    let [project] = await listProjects(user.id);
    expect(project!.analysisStale).toBe(false);

    await db.update(schema.repositories).set({ githubPushedAt: new Date(Date.now() + 3600_000) }).where(eq(schema.repositories.id, repo!.id));
    [project] = await listProjects(user.id);
    expect(project!.analysisStale).toBe(true);
    expect((await getProjectForUser(user.id, project!.id))!.latestAnalysis!.stale).toBe(true);
    expect((await listRepositories(user.id)).find((r) => r.id === repo!.id)!.analysisStale).toBe(true);
  });
});

describe("analysis storage pruning", () => {
  it("keeps evidence only on the newest analyses per repository and drops old failures", async () => {
    const { pruneAnalyses, EVIDENCE_KEEP_PER_REPO } = await import("@/services/maintenance.service");
    const user = await createUserWithPassword({ name: "P", email: "p@example.com", password: "password1234" });
    await importDemoRepositories(user.id);
    const [repoA, repoB] = await db.select().from(schema.repositories).where(eq(schema.repositories.userId, user.id));
    const evidence = { collectedAt: "x" } as never;
    const t = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000);
    const inserted = await db
      .insert(schema.projectAnalyses)
      .values([
        { repositoryId: repoA!.id, status: "completed", evidence, createdAt: t(40) },
        { repositoryId: repoA!.id, status: "completed", evidence, createdAt: t(30) },
        { repositoryId: repoA!.id, status: "completed", evidence, createdAt: t(20) },
        { repositoryId: repoA!.id, status: "completed", evidence, createdAt: t(10) },
        { repositoryId: repoB!.id, status: "completed", evidence, createdAt: t(5) },
        { repositoryId: repoB!.id, status: "failed", createdAt: new Date(Date.now() - 40 * 86400_000) },
      ])
      .returning();

    const result = await pruneAnalyses();
    expect(result).toEqual({ evidenceCleared: 2, failedDeleted: 1 });

    const rows = await db.select().from(schema.projectAnalyses);
    const withEvidence = rows.filter((r) => r.evidence !== null).map((r) => r.id).sort();
    expect(withEvidence).toEqual([inserted[2]!.id, inserted[3]!.id, inserted[4]!.id].sort());
    expect(rows.find((r) => r.id === inserted[0]!.id)?.status).toBe("completed"); // case study row kept, only evidence cleared
    expect(rows.some((r) => r.status === "failed")).toBe(false);
    expect(EVIDENCE_KEEP_PER_REPO).toBe(2);
  });
});
