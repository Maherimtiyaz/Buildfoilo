import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { features } from "@/lib/env";
import { AiError, aiModel, generateStructured, type AiUsage, type ModelTier } from "@/lib/ai/claude";
import { GitHubError, GitHubRateLimitError, assertRepoFullName, type GitHubClient } from "@/lib/github/client";
import type { GhCommit, GhPull, GhTree } from "@/lib/github/types";
import type { Repository, User } from "@/lib/db/schema";
import {
  analysisEvidenceSchema,
  caseStudyModelSchema,
  normalizeCaseStudy,
  type AnalysisEvidence,
  type CaseStudy,
} from "@/schemas/case-study";
import type { SectionKind, Tone } from "@/schemas";
import { BUDGET, selectFiles, summarizeTree, type TreeEntry } from "@/features/analysis/file-filter";
import { redactSecrets, truncate } from "@/features/analysis/redact";
import { detectTechnologies } from "@/features/analysis/detect";
import { buildHeuristicCaseStudy } from "@/features/analysis/heuristic";
import {
  ANALYSIS_SYSTEM_PROMPT,
  SECTION_SYSTEM_PROMPT,
  buildAnalysisUserPrompt,
  buildSectionUserPrompt,
} from "@/features/analysis/prompt";
import { caseStudyToSections } from "@/features/projects/content";
import { getDemoRepository } from "@/features/demo/sample-repos";
import { ApiError } from "@/lib/http";
import { RetryableJobError, createJob, type JobContext } from "./job.service";
import { getClientForUser, getGitHubAccount } from "./github.service";
import { applyCaseStudyToProject, ensureProjectForRepository } from "./project.service";
import { getOwnedRepositories } from "./repository.service";
import { assertAnalysisQuota } from "./ai-quota.service";

const encodePath = (p: string) => p.split("/").map(encodeURIComponent).join("/");

/* --------------------------------------------------------- evidence (stage 1) */

function demoEvidence(repo: Repository): AnalysisEvidence {
  const demo = getDemoRepository(repo.githubRepoId);
  const files = (demo?.files ?? []).map((f) => ({ path: f.path, reason: "sample file", content: f.content, truncated: false }));
  return {
    collectedAt: new Date().toISOString(),
    repository: repoMeta(repo),
    ownerLogin: "buildfolio-demo",
    readme: repo.readme,
    tree: demo?.tree ?? [],
    files,
    skipped: [],
    detected: detectTechnologies(files, repo.languages),
    commits: (demo?.commits ?? []).map((c) => ({ ...c, authoredByOwner: true })),
    commitStats: { sampled: demo?.commits.length ?? 0, byOwner: demo?.commits.length ?? 0 },
    pullRequests: [],
    releases: (demo?.releases ?? []).map((r) => ({ tag: r.tag, name: r.name, publishedAt: r.publishedAt })),
    totalChars: files.reduce((n, f) => n + f.content.length, 0),
  };
}

function repoMeta(repo: Repository): AnalysisEvidence["repository"] {
  return {
    fullName: repo.fullName,
    description: repo.description,
    homepageUrl: repo.homepageUrl,
    primaryLanguage: repo.primaryLanguage,
    languages: repo.languages,
    topics: repo.topics,
    stars: repo.stars,
    forks: repo.forks,
    license: repo.license,
    createdAt: repo.githubCreatedAt?.toISOString() ?? null,
    pushedAt: repo.githubPushedAt?.toISOString() ?? null,
    isFork: repo.isFork,
  };
}

/**
 * Collect a bounded, sanitised evidence bundle for one repository using the
 * official GitHub API only (no cloning, no arbitrary URLs).
 */
export async function collectEvidence(client: GitHubClient, repo: Repository, ownerLogin: string | null): Promise<AnalysisEvidence> {
  const fullName = assertRepoFullName(repo.fullName);

  let entries: TreeEntry[] = [];
  try {
    const tree = await client.get<GhTree>(`/repos/${fullName}/git/trees/${encodeURIComponent(repo.defaultBranch)}?recursive=1`);
    entries = (tree?.tree ?? []).filter((e) => e.type === "blob").map((e) => ({ path: e.path, size: e.size }));
  } catch (err) {
    // 409 = empty repository; anything else except rate limits is non-fatal.
    if (err instanceof GitHubRateLimitError) throw err;
    if (!(err instanceof GitHubError)) throw err;
  }

  const { selected, skipped } = selectFiles(entries);
  const files: AnalysisEvidence["files"] = [];
  let totalChars = repo.readme?.length ?? 0;
  for (const file of selected) {
    if (totalChars >= BUDGET.maxTotalChars) {
      skipped.push({ path: file.path, reason: "token_budget" });
      continue;
    }
    const res = await client
      .request<string>(`/repos/${fullName}/contents/${encodePath(file.path)}?ref=${encodeURIComponent(repo.defaultBranch)}`, {
        accept: "application/vnd.github.raw+json",
        allow404: true,
      })
      .catch((err) => {
        if (err instanceof GitHubRateLimitError) throw err;
        return null;
      });
    if (typeof res?.data !== "string") continue;
    // Binary content that slipped through the extension filter.
    if (/\u0000/.test(res.data.slice(0, 2000))) {
      skipped.push({ path: file.path, reason: "binary" });
      continue;
    }
    const budget = Math.min(BUDGET.maxBytesPerFile, BUDGET.maxTotalChars - totalChars);
    const { text, truncated } = truncate(redactSecrets(res.data), budget);
    totalChars += text.length;
    files.push({ path: file.path, reason: file.category, content: text, truncated });
  }

  const [commits, pulls] = await Promise.all([
    client.get<GhCommit[]>(`/repos/${fullName}/commits?per_page=50`).catch((err) => {
      if (err instanceof GitHubRateLimitError) throw err;
      return [] as GhCommit[];
    }),
    client.get<GhPull[]>(`/repos/${fullName}/pulls?state=all&per_page=30`).catch((err) => {
      if (err instanceof GitHubRateLimitError) throw err;
      return [] as GhPull[];
    }),
  ]);
  const owner = ownerLogin?.toLowerCase() ?? null;
  const commitList = (commits ?? []).map((c) => ({
    sha: c.sha,
    message: redactSecrets(c.commit.message).slice(0, 500),
    date: c.commit.author?.date ?? null,
    authoredByOwner: Boolean(owner && c.author?.login?.toLowerCase() === owner),
  }));

  const releases = await db()
    .select()
    .from(schema.releases)
    .where(eq(schema.releases.repositoryId, repo.id))
    .orderBy(desc(schema.releases.publishedAt))
    .limit(20);

  return analysisEvidenceSchema.parse({
    collectedAt: new Date().toISOString(),
    repository: repoMeta(repo),
    ownerLogin,
    readme: repo.readme,
    tree: summarizeTree(entries),
    files,
    skipped,
    detected: detectTechnologies(files, repo.languages),
    commits: commitList,
    commitStats: { sampled: commitList.length, byOwner: commitList.filter((c) => c.authoredByOwner).length },
    pullRequests: (pulls ?? []).map((p) => ({
      number: p.number,
      title: redactSecrets(p.title).slice(0, 200),
      state: p.state,
      mergedAt: p.merged_at,
      byOwner: Boolean(owner && p.user?.login?.toLowerCase() === owner),
    })),
    releases: releases.map((r) => ({ tag: r.tagName, name: r.name, publishedAt: r.publishedAt?.toISOString() ?? null })),
    totalChars,
  });
}

/* ------------------------------------------------- generation (stages 2–4) */

export async function generateCaseStudy(
  evidence: AnalysisEvidence,
  tone: Tone,
  tier: ModelTier = "draft",
): Promise<{ caseStudy: CaseStudy; model: string; usage: { inputTokens: number; outputTokens: number } | null }> {
  if (!features.ai()) {
    return { caseStudy: buildHeuristicCaseStudy(evidence), model: "heuristic", usage: null };
  }
  // Sum usage across the (at most two) attempts so retries are counted too.
  let usage: { model: string; inputTokens: number; outputTokens: number } | null = null;
  const raw = await generateStructured({
    system: ANALYSIS_SYSTEM_PROMPT,
    user: buildAnalysisUserPrompt(evidence, tone),
    schema: caseStudyModelSchema,
    maxTokens: 16_000,
    effort: "medium",
    tier,
    onUsage: (u: AiUsage) => {
      usage = { model: u.model, inputTokens: (usage?.inputTokens ?? 0) + u.inputTokens, outputTokens: (usage?.outputTokens ?? 0) + u.outputTokens };
    },
  });
  const final = usage as { model: string; inputTokens: number; outputTokens: number } | null;
  return {
    caseStudy: normalizeCaseStudy(raw),
    model: final?.model ?? aiModel(tier),
    usage: final ? { inputTokens: final.inputTokens, outputTokens: final.outputTokens } : null,
  };
}

/* -------------------------------------------------------------- orchestration */

/** Queue analyses for repositories the user owns. Returns one job per repository. */
/**
 * `quality: true` (an explicit "regenerate case study") uses the quality-tier
 * model; everything else uses the cheaper draft tier. Both count against the
 * monthly AI quota.
 */
export async function startAnalyses(user: User, repositoryIds: string[], tone: Tone = "professional", opts: { quality?: boolean } = {}) {
  const repos = await getOwnedRepositories(user.id, repositoryIds);
  if (!repos.length) throw new ApiError(404, "not_found", "No matching repositories");
  // Analyses already in flight are reused and don't consume quota.
  const inflightCount = (
    await db()
      .select({ id: schema.projectAnalyses.id })
      .from(schema.projectAnalyses)
      .where(and(inArray(schema.projectAnalyses.repositoryId, repos.map((r) => r.id)), inArray(schema.projectAnalyses.status, ["pending", "processing"])))
  ).length;
  await assertAnalysisQuota(user.id, repos.length - inflightCount);
  const results: { repositoryId: string; analysisId: string; jobId: string; created: boolean }[] = [];

  for (const repo of repos) {
    // Reuse an in-flight analysis instead of starting a duplicate.
    const [inflight] = await db()
      .select()
      .from(schema.projectAnalyses)
      .where(and(eq(schema.projectAnalyses.repositoryId, repo.id), inArray(schema.projectAnalyses.status, ["pending", "processing"])))
      .limit(1);
    if (inflight?.jobId) {
      results.push({ repositoryId: repo.id, analysisId: inflight.id, jobId: inflight.jobId, created: false });
      continue;
    }
    await db().update(schema.repositories).set({ selected: true }).where(eq(schema.repositories.id, repo.id));
    const [analysis] = await db().insert(schema.projectAnalyses).values({ repositoryId: repo.id, status: "pending" }).returning();
    const { job, created } = await createJob({
      userId: user.id,
      type: "analyze_repository",
      idempotencyKey: `analyze:${repo.id}`,
      payload: { analysisId: analysis!.id, tone, quality: Boolean(opts.quality) },
    });
    await db().update(schema.projectAnalyses).set({ jobId: job.id }).where(eq(schema.projectAnalyses.id, analysis!.id));
    results.push({ repositoryId: repo.id, analysisId: analysis!.id, jobId: job.id, created });
  }
  return results;
}

function userFacingAnalysisError(err: unknown): string {
  if (err instanceof AiError) return err.message;
  if (err instanceof GitHubRateLimitError) return "GitHub rate limit reached. The analysis will retry automatically.";
  if (err instanceof GitHubError) return err.message;
  return "Analysis failed unexpectedly. Please try again.";
}

/** Background job body for `analyze_repository`. */
export async function runAnalysisJob(ctx: JobContext) {
  const analysisId = String(ctx.job.payload.analysisId ?? "");
  const tone = (ctx.job.payload.tone as Tone | undefined) ?? "professional";
  const tier: ModelTier = ctx.job.payload.quality ? "quality" : "draft";
  const [row] = await db()
    .select({ analysis: schema.projectAnalyses, repo: schema.repositories })
    .from(schema.projectAnalyses)
    .innerJoin(schema.repositories, eq(schema.repositories.id, schema.projectAnalyses.repositoryId))
    .where(and(eq(schema.projectAnalyses.id, analysisId), eq(schema.repositories.userId, ctx.job.userId)));
  if (!row) throw new Error("Analysis not found");
  const { repo } = row;

  await db().update(schema.projectAnalyses).set({ status: "processing", error: null }).where(eq(schema.projectAnalyses.id, analysisId));

  try {
    await ctx.progress(10, "Collecting repository data");
    let evidence: AnalysisEvidence;
    if (repo.isDemo) {
      evidence = demoEvidence(repo);
    } else {
      const client = await getClientForUser(ctx.job.userId);
      if (!client) throw new ApiError(400, "github_not_connected", "Connect GitHub to analyse this repository.");
      const account = await getGitHubAccount(ctx.job.userId);
      evidence = await collectEvidence(client, repo, account?.login ?? null);
    }
    await ctx.checkCancelled();

    await ctx.progress(40, features.ai() ? "Generating case study with Claude" : "Building case study from repository evidence");
    const { caseStudy, model, usage } = await generateCaseStudy(evidence, tone, tier);
    await ctx.checkCancelled();

    await ctx.progress(85, "Saving project");
    await db()
      .update(schema.projectAnalyses)
      .set({
        status: "completed",
        generatedContent: caseStudy,
        evidence,
        confidence: caseStudy.confidence.overall,
        model,
        inputTokens: usage?.inputTokens ?? null,
        outputTokens: usage?.outputTokens ?? null,
        analyzedAt: new Date(),
      })
      .where(eq(schema.projectAnalyses.id, analysisId));

    const project = await ensureProjectForRepository(ctx.job.userId, repo, caseStudy);
    await applyCaseStudyToProject(project.id, caseStudy, model === "heuristic" ? "heuristic" : "ai", tone);
    return { projectId: project.id, model };
  } catch (err) {
    const retryable = (err instanceof AiError && err.retryable) || err instanceof GitHubRateLimitError;
    const willRetry = retryable && ctx.job.attempts < 3;
    await db()
      .update(schema.projectAnalyses)
      .set(willRetry ? { status: "pending", error: userFacingAnalysisError(err) } : { status: "failed", error: userFacingAnalysisError(err) })
      .where(eq(schema.projectAnalyses.id, analysisId));
    if (retryable) {
      throw new RetryableJobError(
        userFacingAnalysisError(err),
        err instanceof GitHubRateLimitError ? err.resetAt.getTime() - Date.now() : 5_000 * ctx.job.attempts,
      );
    }
    throw err instanceof ApiError || err instanceof AiError ? new Error(err.message) : err;
  }
}

export async function getAnalysisForUser(userId: string, analysisId: string) {
  const [row] = await db()
    .select({ analysis: schema.projectAnalyses, repo: schema.repositories })
    .from(schema.projectAnalyses)
    .innerJoin(schema.repositories, eq(schema.repositories.id, schema.projectAnalyses.repositoryId))
    .where(and(eq(schema.projectAnalyses.id, analysisId), eq(schema.repositories.userId, userId)));
  return row ?? null;
}

export async function listAnalyses(userId: string, limit = 50) {
  return db()
    .select({
      id: schema.projectAnalyses.id,
      status: schema.projectAnalyses.status,
      model: schema.projectAnalyses.model,
      confidence: schema.projectAnalyses.confidence,
      error: schema.projectAnalyses.error,
      analyzedAt: schema.projectAnalyses.analyzedAt,
      createdAt: schema.projectAnalyses.createdAt,
      jobId: schema.projectAnalyses.jobId,
      repositoryId: schema.repositories.id,
      repositoryName: schema.repositories.name,
      isDemo: schema.repositories.isDemo,
      projectId: schema.projects.id,
    })
    .from(schema.projectAnalyses)
    .innerJoin(schema.repositories, eq(schema.repositories.id, schema.projectAnalyses.repositoryId))
    .leftJoin(schema.projects, eq(schema.projects.repositoryId, schema.repositories.id))
    .where(eq(schema.repositories.userId, userId))
    .orderBy(desc(schema.projectAnalyses.createdAt))
    .limit(limit);
}

export async function latestCompletedAnalysis(repositoryId: string) {
  const [row] = await db()
    .select()
    .from(schema.projectAnalyses)
    .where(and(eq(schema.projectAnalyses.repositoryId, repositoryId), eq(schema.projectAnalyses.status, "completed")))
    .orderBy(desc(schema.projectAnalyses.analyzedAt))
    .limit(1);
  return row ?? null;
}

/* ------------------------------------------------------- section regeneration */

const sectionOutputSchema = z.object({
  body: z.string(),
  basis: z.enum(["verified", "inferred"]),
  evidence: z.array(z.string()),
  note: z.string(),
});

/**
 * Produce a replacement for one section. The result is returned to the editor
 * as a suggestion; nothing is saved until the user accepts it.
 */
export async function regenerateSection(input: {
  repositoryId: string;
  kind: SectionKind;
  title: string;
  currentBody: string;
  tone: Tone;
}): Promise<{ body: string; basis: "verified" | "inferred"; evidence: string[]; note: string; model: string }> {
  const analysis = await latestCompletedAnalysis(input.repositoryId);
  if (!analysis?.evidence) {
    throw new ApiError(409, "no_analysis", "Analyse this repository first, then regenerate sections.");
  }
  const evidence = analysisEvidenceSchema.parse(analysis.evidence);

  if (!features.ai()) {
    const sections = caseStudyToSections(buildHeuristicCaseStudy(evidence), "heuristic");
    const match = sections.find((s) => s.kind === input.kind);
    return {
      body: match?.body ?? "",
      basis: "verified",
      evidence: match?.evidence ?? [],
      note: "Generated without AI (no ANTHROPIC_API_KEY configured): only facts found in the repository are included.",
      model: "heuristic",
    };
  }
  const out = await generateStructured({
    system: SECTION_SYSTEM_PROMPT,
    user: buildSectionUserPrompt({ evidence, ...input }),
    schema: sectionOutputSchema,
    maxTokens: 8_000,
    effort: "low",
    tier: "draft",
  });
  return {
    body: out.body.slice(0, 20_000),
    basis: out.basis,
    evidence: out.evidence.slice(0, 30).map((e) => e.slice(0, 300)),
    note: out.note.slice(0, 500),
    model: aiModel("draft"),
  };
}
