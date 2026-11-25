import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { GitHubAuthError, GitHubRateLimitError, type GitHubClient } from "@/lib/github/client";
import type { GhRelease, GhRepo } from "@/lib/github/types";
import type { Repository } from "@/lib/db/schema";
import { redactSecrets, truncate } from "@/features/analysis/redact";
import { BUDGET } from "@/features/analysis/file-filter";
import { RetryableJobError, type JobContext } from "./job.service";
import { getClientForUser, getGitHubAccount } from "./github.service";
import { DEMO_REPOSITORIES } from "@/features/demo/sample-repos";
import { chunk, excludedSet } from "@/lib/db/upsert";
import { invalidatePublicPortfolio } from "@/lib/cache";

/** Map GitHub's repository payload to our columns (list-endpoint fields only). */
export function mapRepo(r: GhRepo) {
  return {
    githubRepoId: r.id,
    name: r.name,
    fullName: r.full_name,
    description: r.description,
    primaryLanguage: r.language,
    topics: r.topics ?? [],
    stars: r.stargazers_count,
    forks: r.forks_count,
    visibility: r.visibility ?? (r.private ? "private" : "public"),
    isFork: r.fork,
    isArchived: r.archived,
    homepageUrl: r.homepage || null,
    repositoryUrl: r.html_url,
    defaultBranch: r.default_branch,
    license: r.license?.spdx_id && r.license.spdx_id !== "NOASSERTION" ? r.license.spdx_id : (r.license?.name ?? null),
    githubCreatedAt: new Date(r.created_at),
    githubUpdatedAt: new Date(r.updated_at),
    githubPushedAt: r.pushed_at ? new Date(r.pushed_at) : null,
  };
}

/** Columns `mapRepo` writes; refreshed on every sync. */
const MAPPED_REPO_COLUMNS = [
  "name", "fullName", "description", "primaryLanguage", "topics", "stars", "forks", "visibility", "isFork", "isArchived",
  "homepageUrl", "repositoryUrl", "defaultBranch", "license", "githubCreatedAt", "githubUpdatedAt", "githubPushedAt",
] as const satisfies readonly (keyof ReturnType<typeof mapRepo>)[];

function wrapGitHubError(err: unknown): never {
  if (err instanceof GitHubRateLimitError) {
    throw new RetryableJobError(err.message, Math.max(0, err.resetAt.getTime() - Date.now()));
  }
  if (err instanceof GitHubAuthError) throw err;
  throw err;
}

/** README, languages and releases for one repository. Skipped when unchanged since last sync. */
async function syncRepositoryDetails(client: GitHubClient, repo: Repository) {
  const fullName = repo.fullName;
  const [languages, readmeRes, releases] = await Promise.all([
    client.get<Record<string, number>>(`/repos/${fullName}/languages`).catch(() => null),
    client.request<string>(`/repos/${fullName}/readme`, { accept: "application/vnd.github.raw+json", allow404: true }).catch(() => null),
    client.get<GhRelease[]>(`/repos/${fullName}/releases?per_page=20`).catch(() => [] as GhRelease[]),
  ]);
  const readme = typeof readmeRes?.data === "string" ? truncate(redactSecrets(readmeRes.data), BUDGET.maxReadmeChars).text : null;

  await db()
    .update(schema.repositories)
    .set({
      languages: languages ?? repo.languages,
      readme,
      detailsSyncedForPushAt: repo.githubPushedAt,
      lastSyncedAt: new Date(),
    })
    .where(eq(schema.repositories.id, repo.id));

  const releaseRows = (releases ?? [])
    .filter((r) => !r.draft)
    .map((rel) => ({
      repositoryId: repo.id,
      githubReleaseId: rel.id,
      tagName: rel.tag_name,
      name: rel.name,
      body: rel.body ? truncate(redactSecrets(rel.body), 10_000).text : null,
      isPrerelease: rel.prerelease,
      publishedAt: rel.published_at ? new Date(rel.published_at) : null,
      url: rel.html_url,
    }));
  if (releaseRows.length) {
    await db()
      .insert(schema.releases)
      .values(releaseRows)
      .onConflictDoUpdate({
        target: [schema.releases.repositoryId, schema.releases.githubReleaseId],
        set: excludedSet(schema.releases, ["tagName", "name", "body", "isPrerelease", "publishedAt", "url"]),
      });
  }
}

/**
 * Full repository sync for a user (runs as a background job).
 * - Lists repositories the user owns (+ private ones if authorised), paginated.
 * - Upserts list metadata for all of them.
 * - Fetches README/languages/releases only for repositories whose pushed_at
 *   changed since the last detail sync, so re-syncs are cheap.
 */
export async function syncRepositories(userId: string, ctx?: JobContext): Promise<{ total: number; detailed: number }> {
  const client = await getClientForUser(userId);
  if (!client) throw new Error("GitHub is not connected");
  const account = await getGitHubAccount(userId);

  await ctx?.progress(5, "Fetching repository list");
  let list: GhRepo[];
  try {
    list = await client.paginate<GhRepo>(
      `/user/repos?affiliation=owner&sort=pushed&visibility=${account?.privateReposAuthorized ? "all" : "public"}`,
      10,
    );
  } catch (err) {
    wrapGitHubError(err);
  }

  // One multi-row upsert per 100 repositories instead of one query each.
  const syncedAt = new Date();
  for (const part of chunk(list, 100)) {
    if (!part.length) continue;
    await db()
      .insert(schema.repositories)
      .values(part.map((r) => ({ ...mapRepo(r), userId, lastSyncedAt: syncedAt })))
      .onConflictDoUpdate({
        target: [schema.repositories.userId, schema.repositories.githubRepoId],
        set: excludedSet(schema.repositories, [...MAPPED_REPO_COLUMNS, "lastSyncedAt"]),
      });
  }

  // Repositories that disappeared from GitHub (deleted/transferred/now private
  // without permission) are removed unless the user imported them.
  const ids = list.map((r) => r.id);
  const stale = await db()
    .select({ id: schema.repositories.id, githubRepoId: schema.repositories.githubRepoId, selected: schema.repositories.selected })
    .from(schema.repositories)
    .where(and(eq(schema.repositories.userId, userId), eq(schema.repositories.isDemo, false)));
  const toDelete = stale.filter((r) => !ids.includes(r.githubRepoId) && !r.selected).map((r) => r.id);
  if (toDelete.length) await db().delete(schema.repositories).where(inArray(schema.repositories.id, toDelete));

  const needsDetails = await db()
    .select()
    .from(schema.repositories)
    .where(
      and(
        eq(schema.repositories.userId, userId),
        eq(schema.repositories.isDemo, false),
        sql`(${schema.repositories.detailsSyncedForPushAt} is null or ${schema.repositories.detailsSyncedForPushAt} is distinct from ${schema.repositories.githubPushedAt})`,
      ),
    )
    .orderBy(desc(schema.repositories.githubPushedAt))
    .limit(60);

  let done = 0;
  for (const repo of needsDetails) {
    await ctx?.checkCancelled();
    try {
      await syncRepositoryDetails(client, repo);
    } catch (err) {
      wrapGitHubError(err);
    }
    done++;
    await ctx?.progress(10 + (done / needsDetails.length) * 85, `Synced ${repo.name}`);
  }

  await db().update(schema.githubAccounts).set({ lastSyncedAt: new Date() }).where(eq(schema.githubAccounts.userId, userId));
  return { total: list.length, detailed: done };
}

/* ----------------------------------------------------------------- queries */

/** True when the repository was pushed to after the analysis ran (a minute of slack for clock skew). */
export function isAnalysisStale(pushedAt: Date | null, analyzedAt: Date | null): boolean {
  return Boolean(pushedAt && analyzedAt && pushedAt.getTime() > analyzedAt.getTime() + 60_000);
}

export type RepoFilter = "all" | "featured" | "recent" | "starred" | "analyzed" | "not_analyzed" | "imported";

export type RepositoryListItem = Repository & {
  analysisStatus: "pending" | "processing" | "completed" | "failed" | null;
  /** The repository received pushes after its last completed analysis. */
  analysisStale: boolean;
  projectId: string | null;
  featured: boolean;
  hidden: boolean;
};

export async function listRepositories(userId: string, opts: { filter?: RepoFilter; language?: string | null } = {}): Promise<RepositoryListItem[]> {
  const latestAnalysis = db()
    .selectDistinctOn([schema.projectAnalyses.repositoryId], {
      repositoryId: schema.projectAnalyses.repositoryId,
      status: schema.projectAnalyses.status,
      analyzedAt: schema.projectAnalyses.analyzedAt,
    })
    .from(schema.projectAnalyses)
    .orderBy(schema.projectAnalyses.repositoryId, desc(schema.projectAnalyses.createdAt))
    .as("latest_analysis");

  const rows = await db()
    .select({
      repo: schema.repositories,
      analysisStatus: latestAnalysis.status,
      analyzedAt: latestAnalysis.analyzedAt,
      projectId: schema.projects.id,
      featured: schema.projects.featured,
      hidden: schema.projects.hidden,
    })
    .from(schema.repositories)
    .leftJoin(latestAnalysis, eq(latestAnalysis.repositoryId, schema.repositories.id))
    .leftJoin(schema.projects, eq(schema.projects.repositoryId, schema.repositories.id))
    .where(
      and(
        eq(schema.repositories.userId, userId),
        opts.language ? eq(schema.repositories.primaryLanguage, opts.language) : undefined,
      ),
    )
    .orderBy(desc(schema.repositories.githubPushedAt), asc(schema.repositories.name));

  let items: RepositoryListItem[] = rows.map((r) => ({
    ...r.repo,
    analysisStatus: r.analysisStatus,
    analysisStale: r.analysisStatus === "completed" && isAnalysisStale(r.repo.githubPushedAt, r.analyzedAt),
    projectId: r.projectId,
    featured: r.featured ?? false,
    hidden: r.hidden ?? false,
  }));

  switch (opts.filter) {
    case "featured":
      items = items.filter((i) => i.featured);
      break;
    case "recent": {
      const cutoff = Date.now() - 90 * 24 * 3600 * 1000;
      items = items.filter((i) => (i.githubPushedAt?.getTime() ?? 0) >= cutoff);
      break;
    }
    case "starred":
      items = [...items].sort((a, b) => b.stars - a.stars);
      break;
    case "analyzed":
      items = items.filter((i) => i.analysisStatus === "completed");
      break;
    case "not_analyzed":
      items = items.filter((i) => i.analysisStatus !== "completed");
      break;
    case "imported":
      items = items.filter((i) => i.selected);
      break;
  }
  return items;
}

export async function listLanguages(userId: string): Promise<string[]> {
  const rows = await db()
    .selectDistinct({ lang: schema.repositories.primaryLanguage })
    .from(schema.repositories)
    .where(and(eq(schema.repositories.userId, userId), isNotNull(schema.repositories.primaryLanguage)));
  return rows.map((r) => r.lang!).sort();
}

/** Repositories owned by the user, by id — the IDOR guard for every repo action. */
export async function getOwnedRepositories(userId: string, ids: string[]): Promise<Repository[]> {
  if (!ids.length) return [];
  return db()
    .select()
    .from(schema.repositories)
    .where(and(eq(schema.repositories.userId, userId), inArray(schema.repositories.id, ids)));
}

export async function setRepositoriesSelected(userId: string, ids: string[], selected: boolean): Promise<number> {
  const owned = await getOwnedRepositories(userId, ids);
  if (!owned.length) return 0;
  await db()
    .update(schema.repositories)
    .set({ selected })
    .where(and(eq(schema.repositories.userId, userId), inArray(schema.repositories.id, owned.map((r) => r.id))));
  return owned.length;
}

/* -------------------------------------------------------------- demo mode */

/**
 * Loads clearly-labelled sample repositories so the full workflow can be
 * explored without GitHub credentials. Never presented as the user's real data.
 */
export async function importDemoRepositories(userId: string): Promise<number> {
  for (const demo of DEMO_REPOSITORIES) {
    const values = {
      userId,
      githubRepoId: demo.id,
      name: demo.name,
      fullName: `buildfolio-demo/${demo.name}`,
      description: demo.description,
      readme: demo.readme,
      primaryLanguage: demo.primaryLanguage,
      languages: demo.languages,
      topics: demo.topics,
      stars: demo.stars,
      forks: demo.forks,
      visibility: "public",
      homepageUrl: null,
      repositoryUrl: `https://github.com/buildfolio-demo/${demo.name}`,
      defaultBranch: "main",
      license: demo.license,
      githubCreatedAt: new Date(demo.createdAt),
      githubUpdatedAt: new Date(demo.pushedAt),
      githubPushedAt: new Date(demo.pushedAt),
      detailsSyncedForPushAt: new Date(demo.pushedAt),
      isDemo: true,
      lastSyncedAt: new Date(),
    };
    const [repo] = await db()
      .insert(schema.repositories)
      .values(values)
      .onConflictDoUpdate({ target: [schema.repositories.userId, schema.repositories.githubRepoId], set: values })
      .returning();
    for (const rel of demo.releases) {
      const relValues = {
        repositoryId: repo!.id,
        githubReleaseId: rel.id,
        tagName: rel.tag,
        name: rel.name,
        body: rel.body,
        isPrerelease: false,
        publishedAt: new Date(rel.publishedAt),
        url: null,
      };
      await db()
        .insert(schema.releases)
        .values(relValues)
        .onConflictDoUpdate({ target: [schema.releases.repositoryId, schema.releases.githubReleaseId], set: relValues });
    }
  }
  return DEMO_REPOSITORIES.length;
}

export async function removeDemoData(userId: string) {
  const demoRepos = db()
    .select({ id: schema.repositories.id })
    .from(schema.repositories)
    .where(and(eq(schema.repositories.userId, userId), eq(schema.repositories.isDemo, true)));
  await db().delete(schema.projects).where(and(eq(schema.projects.userId, userId), inArray(schema.projects.repositoryId, demoRepos)));
  await db().delete(schema.repositories).where(and(eq(schema.repositories.userId, userId), eq(schema.repositories.isDemo, true)));
  await db().delete(schema.contributions).where(and(eq(schema.contributions.userId, userId), sql`${schema.contributions.metadata}->>'demo' = 'true'`));
  await invalidatePublicPortfolio(userId);
}
