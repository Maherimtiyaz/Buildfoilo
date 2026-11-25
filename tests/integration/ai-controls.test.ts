import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { setupTestDb, resetTables } from "../helpers/db";
import { schema } from "@/lib/db";
import { __resetEnvForTests } from "@/lib/env";
import { __setClaudeClientForTests, generateStructured } from "@/lib/ai/claude";
import { createUserWithPassword } from "@/services/user.service";
import { importDemoRepositories } from "@/services/repository.service";
import { startAnalyses } from "@/services/analysis.service";
import { getAiUsage, consumeSectionRewrite } from "@/services/ai-quota.service";
import { runJobAttempt } from "@/services/job.service";
import { JOB_HANDLERS } from "@/jobs/registry";
import { eventForJob, AI_JOB_EVENT, JOB_EVENT } from "@/jobs/inngest";
import type { Database } from "@/lib/db/types";
import { validModelOutput } from "../unit/case-study.test";

let db: Database;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await setupTestDb()));
afterAll(async () => close());
beforeEach(async () => {
  await resetTables(db);
  await db.delete(schema.rateLimits);
  process.env.ANTHROPIC_API_KEY = "test-key";
  process.env.AI_MONTHLY_ANALYSES = "3";
  process.env.AI_MONTHLY_SECTION_REWRITES = "2";
  __resetEnvForTests();
});
afterEach(() => {
  for (const k of ["ANTHROPIC_API_KEY", "AI_MONTHLY_ANALYSES", "AI_MONTHLY_SECTION_REWRITES", "AI_INSTANCE_CONCURRENCY"]) delete process.env[k];
  __resetEnvForTests();
  __setClaudeClientForTests(null);
});

function fakeClaude(impl?: (params: { model: string }) => Promise<unknown>) {
  const parse = vi.fn(impl ?? (async (params: { model: string }) => ({ stop_reason: "end_turn", parsed_output: validModelOutput, model: params.model, usage: { input_tokens: 10, output_tokens: 5 } })));
  __setClaudeClientForTests({ beta: { messages: { parse } } } as unknown as Anthropic);
  return parse;
}

async function userWithRepos() {
  const user = await createUserWithPassword({ name: "Q", email: "q@example.com", password: "password1234" });
  await importDemoRepositories(user.id);
  const repos = await db.select().from(schema.repositories).where(eq(schema.repositories.userId, user.id));
  return { user, repos };
}

describe("model tiers", () => {
  it("drafts with the draft model and regenerates with the quality model", async () => {
    const parse = fakeClaude();
    const { user, repos } = await userWithRepos();
    const [first] = await startAnalyses(user, [repos[0]!.id]);
    await runJobAttempt(first!.jobId, JOB_HANDLERS);
    const [again] = await startAnalyses(user, [repos[0]!.id], "technical", { quality: true });
    await runJobAttempt(again!.jobId, JOB_HANDLERS);

    expect(parse.mock.calls.map((c) => (c[0] as { model: string }).model)).toEqual(["claude-sonnet-5-5", "claude-opus-5-5"]);
    const rows = await db.select().from(schema.projectAnalyses);
    expect(rows.map((r) => r.model).sort()).toEqual(["claude-opus-5-5", "claude-sonnet-5-5"]);
    expect(rows.every((r) => r.inputTokens === 10 && r.outputTokens === 5)).toBe(true);
  });
});

describe("monthly quotas", () => {
  it("blocks analyses beyond the quota and reports usage; heuristic and failed runs don't count", async () => {
    fakeClaude();
    const { user, repos } = await userWithRepos();
    const first = await startAnalyses(user, repos.map((r) => r.id)); // 3 repos = the whole quota
    expect(first.every((r) => r.created)).toBe(true);
    // Re-requesting while they're still running reuses the in-flight analysis and costs nothing.
    const reused = await startAnalyses(user, [repos[0]!.id]);
    expect(reused[0]).toMatchObject({ created: false, analysisId: first.find((f) => f.repositoryId === repos[0]!.id)!.analysisId });

    for (const job of await db.select().from(schema.jobs)) await runJobAttempt(job.id, JOB_HANDLERS);
    // Quota exhausted: a new analysis is refused with a clear 429.
    await expect(startAnalyses(user, [repos[0]!.id])).rejects.toMatchObject({ status: 429, code: "ai_quota_exceeded" });

    // Failed and heuristic analyses are free.
    await db.update(schema.projectAnalyses).set({ status: "failed" }).where(eq(schema.projectAnalyses.repositoryId, repos[1]!.id));
    await db.update(schema.projectAnalyses).set({ model: "heuristic" }).where(eq(schema.projectAnalyses.repositoryId, repos[2]!.id));
    const usage = await getAiUsage(user.id);
    expect(usage.enabled && usage.analyses).toEqual({ used: 1, limit: 3 });
  });

  it("limits AI section rewrites per month", async () => {
    const { user } = await userWithRepos();
    await consumeSectionRewrite(user.id);
    await consumeSectionRewrite(user.id);
    await expect(consumeSectionRewrite(user.id)).rejects.toMatchObject({ status: 429, code: "ai_quota_exceeded" });
    const usage = await getAiUsage(user.id);
    expect(usage.enabled && usage.sectionRewrites).toEqual({ used: 3, limit: 2 });
  });

  it("doesn't apply quotas without an API key (evidence-only analyses)", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    __resetEnvForTests();
    const { user, repos } = await userWithRepos();
    for (let i = 0; i < 3; i++) {
      for (const r of await startAnalyses(user, repos.map((x) => x.id))) await runJobAttempt(r.jobId, JOB_HANDLERS);
    }
    expect((await getAiUsage(user.id)).enabled).toBe(false);
  });
});

describe("throughput controls", () => {
  it("caps concurrent Claude calls per instance", async () => {
    process.env.AI_INSTANCE_CONCURRENCY = "2";
    __resetEnvForTests();
    let running = 0;
    let peak = 0;
    fakeClaude(async (params) => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 30));
      running--;
      return { stop_reason: "end_turn", parsed_output: { ok: true }, model: params.model };
    });
    const schemaOk = z.object({ ok: z.boolean() });
    await Promise.all(Array.from({ length: 6 }, () => generateStructured({ system: "s", user: "u", schema: schemaOk })));
    expect(peak).toBe(2);
  });

  it("routes AI jobs to the globally throttled Inngest function", () => {
    expect(eventForJob("analyze_repository")).toBe(AI_JOB_EVENT);
    expect(eventForJob("generate_release_notes")).toBe(AI_JOB_EVENT);
    expect(eventForJob("sync_repositories")).toBe(JOB_EVENT);
    expect(eventForJob("aggregate_contributions")).toBe(JOB_EVENT);
  });
});
