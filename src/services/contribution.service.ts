import "server-only";
import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { GitHubRateLimitError } from "@/lib/github/client";
import type { DateRange } from "@/schemas";
import { bucketKey, rangeStart } from "@/features/contributions/range";
import { getDemoRepository } from "@/features/demo/sample-repos";
import { RetryableJobError, type JobContext } from "./job.service";
import { getClientForUser, getGitHubAccount } from "./github.service";
import { invalidatePublicPortfolio } from "@/lib/cache";

type RepoRef = { nameWithOwner: string; isPrivate: boolean; owner: { login: string } };

type ContributionsQuery = {
  viewer: {
    login: string;
    contributionsCollection: {
      startedAt: string;
      endedAt: string;
      restrictedContributionsCount: number;
      contributionCalendar: { weeks: { contributionDays: { date: string; contributionCount: number }[] }[] };
      commitContributionsByRepository: {
        repository: RepoRef;
        contributions: { nodes: { occurredAt: string; commitCount: number }[] };
      }[];
      pullRequestContributions: {
        nodes: { occurredAt: string; pullRequest: { id: string; title: string; url: string; merged: boolean; repository: RepoRef } }[];
      };
      issueContributions: {
        nodes: { occurredAt: string; issue: { id: string; title: string; url: string; repository: RepoRef } }[];
      };
    };
  };
};

const QUERY = `query($from: DateTime!, $to: DateTime!) {
  viewer {
    login
    contributionsCollection(from: $from, to: $to) {
      startedAt endedAt restrictedContributionsCount
      contributionCalendar { weeks { contributionDays { date contributionCount } } }
      commitContributionsByRepository(maxRepositories: 50) {
        repository { nameWithOwner isPrivate owner { login } }
        contributions(first: 100) { nodes { occurredAt commitCount } }
      }
      pullRequestContributions(first: 100) {
        nodes { occurredAt pullRequest { id title url merged repository { nameWithOwner isPrivate owner { login } } } }
      }
      issueContributions(first: 100) {
        nodes { occurredAt issue { id title url repository { nameWithOwner isPrivate owner { login } } } }
      }
    }
  }
}`;

type Row = typeof schema.contributions.$inferInsert;

async function upsertContributions(rows: Row[]) {
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    if (!chunk.length) continue;
    await db()
      .insert(schema.contributions)
      .values(chunk)
      .onConflictDoUpdate({
        target: [schema.contributions.userId, schema.contributions.type, schema.contributions.externalId],
        set: {
          count: sql`excluded.count`,
          occurredAt: sql`excluded.occurred_at`,
          metadata: sql`excluded.metadata`,
          repositoryId: sql`excluded.repository_id`,
          isPrivate: sql`excluded.is_private`,
          isOwnRepository: sql`excluded.is_own_repository`,
        },
      });
  }
}

/**
 * Aggregate contribution data (background job). GitHub's contributions API
 * covers one year per query; we fetch the last 12 months. Older history is
 * represented only by repository creation dates and releases — the UI says so.
 */
export async function aggregateContributions(userId: string, ctx?: JobContext) {
  const repos = await db().select().from(schema.repositories).where(eq(schema.repositories.userId, userId));
  const byFullName = new Map(repos.map((r) => [r.fullName.toLowerCase(), r]));
  const rows: Row[] = [];

  // Repository creation + releases, from synced data (all history we have).
  for (const r of repos) {
    if (r.githubCreatedAt) {
      rows.push({
        userId, repositoryId: r.id, type: "repository_created", externalId: `repo:${r.githubRepoId}`,
        repoFullName: r.fullName, isOwnRepository: true, isPrivate: r.visibility !== "public",
        occurredAt: r.githubCreatedAt, metadata: r.isDemo ? { demo: true } : {},
      });
    }
  }
  const releases = await db()
    .select({ release: schema.releases, repo: schema.repositories })
    .from(schema.releases)
    .innerJoin(schema.repositories, eq(schema.repositories.id, schema.releases.repositoryId))
    .where(eq(schema.repositories.userId, userId));
  for (const { release, repo } of releases) {
    if (!release.publishedAt) continue;
    rows.push({
      userId, repositoryId: repo.id, type: "release", externalId: `release:${repo.githubRepoId}:${release.githubReleaseId}`,
      repoFullName: repo.fullName, isOwnRepository: true, isPrivate: repo.visibility !== "public",
      occurredAt: release.publishedAt, metadata: { tag: release.tagName, ...(repo.isDemo ? { demo: true } : {}) },
    });
  }

  // Demo repositories: commits from the sample dataset.
  for (const r of repos.filter((x) => x.isDemo)) {
    for (const c of getDemoRepository(r.githubRepoId)?.commits ?? []) {
      rows.push({
        userId, repositoryId: r.id, type: "commit", externalId: `demo:${r.githubRepoId}:${c.sha}`,
        repoFullName: r.fullName, isOwnRepository: true, isPrivate: false, count: 1,
        occurredAt: new Date(c.date), metadata: { demo: true, message: c.message },
      });
    }
  }

  await ctx?.progress(20, "Fetching GitHub contribution data");
  const client = await getClientForUser(userId);
  const account = await getGitHubAccount(userId);
  let coverage: { from: string; to: string } | null = null;
  let restricted = 0;

  if (client && account) {
    const to = new Date();
    const from = new Date(to);
    from.setFullYear(from.getFullYear() - 1);
    let data: ContributionsQuery;
    try {
      data = await client.graphql<ContributionsQuery>(QUERY, { from: from.toISOString(), to: to.toISOString() });
    } catch (err) {
      if (err instanceof GitHubRateLimitError) throw new RetryableJobError(err.message, err.resetAt.getTime() - Date.now());
      throw err;
    }
    const cc = data.viewer.contributionsCollection;
    const login = data.viewer.login.toLowerCase();
    coverage = { from: cc.startedAt, to: cc.endedAt };
    restricted = cc.restrictedContributionsCount;
    const own = (repo: RepoRef) => repo.owner.login.toLowerCase() === login;

    for (const week of cc.contributionCalendar.weeks) {
      for (const day of week.contributionDays) {
        rows.push({
          userId, type: "calendar_day", externalId: day.date, isOwnRepository: true,
          count: day.contributionCount, occurredAt: new Date(`${day.date}T12:00:00Z`), metadata: {},
        });
      }
    }
    for (const entry of cc.commitContributionsByRepository) {
      const repo = byFullName.get(entry.repository.nameWithOwner.toLowerCase());
      for (const node of entry.contributions.nodes) {
        rows.push({
          userId, repositoryId: repo?.id ?? null, type: "commit",
          externalId: `${entry.repository.nameWithOwner}:${node.occurredAt.slice(0, 10)}`,
          repoFullName: entry.repository.nameWithOwner, isOwnRepository: own(entry.repository),
          isPrivate: entry.repository.isPrivate, count: node.commitCount, occurredAt: new Date(node.occurredAt), metadata: {},
        });
      }
    }
    for (const node of cc.pullRequestContributions.nodes) {
      const pr = node.pullRequest;
      rows.push({
        userId, repositoryId: byFullName.get(pr.repository.nameWithOwner.toLowerCase())?.id ?? null, type: "pull_request",
        externalId: pr.id, repoFullName: pr.repository.nameWithOwner, isOwnRepository: own(pr.repository),
        isPrivate: pr.repository.isPrivate, occurredAt: new Date(node.occurredAt),
        metadata: { title: pr.title.slice(0, 200), url: pr.url, merged: pr.merged },
      });
    }
    for (const node of cc.issueContributions.nodes) {
      const issue = node.issue;
      rows.push({
        userId, repositoryId: byFullName.get(issue.repository.nameWithOwner.toLowerCase())?.id ?? null, type: "issue",
        externalId: issue.id, repoFullName: issue.repository.nameWithOwner, isOwnRepository: own(issue.repository),
        isPrivate: issue.repository.isPrivate, occurredAt: new Date(node.occurredAt),
        metadata: { title: issue.title.slice(0, 200), url: issue.url },
      });
    }
  }

  await ctx?.progress(70, "Saving contribution data");
  await upsertContributions(rows);
  await invalidatePublicPortfolio(userId);
  return { rows: rows.length, coverage, restrictedContributions: restricted };
}

/* ----------------------------------------------------------------- queries */

export async function getContributionSummary(userId: string, range: DateRange, opts: { publicOnly?: boolean } = {}) {
  const start = rangeStart(range);
  const rows = await db()
    .select()
    .from(schema.contributions)
    .where(
      and(
        eq(schema.contributions.userId, userId),
        start ? gte(schema.contributions.occurredAt, start) : undefined,
        opts.publicOnly ? eq(schema.contributions.isPrivate, false) : undefined,
      ),
    )
    .orderBy(asc(schema.contributions.occurredAt));

  const totals = { commits: 0, pullRequests: 0, mergedPullRequests: 0, issues: 0, releases: 0, repositoriesCreated: 0 };
  const scope = { ownCommits: 0, externalCommits: 0, publicCommits: 0, privateCommits: 0 };
  const series = new Map<string, { commits: number; pullRequests: number; issues: number; releases: number }>();
  const byRepo = new Map<string, number>();
  const calendar: { date: string; count: number }[] = [];
  const timeline: { date: string; type: string; repo: string | null; label: string }[] = [];

  for (const r of rows) {
    if (r.type === "calendar_day") {
      calendar.push({ date: r.externalId, count: r.count });
      continue;
    }
    const key = bucketKey(r.occurredAt, range);
    const bucket = series.get(key) ?? { commits: 0, pullRequests: 0, issues: 0, releases: 0 };
    switch (r.type) {
      case "commit":
        totals.commits += r.count;
        bucket.commits += r.count;
        if (r.isOwnRepository) scope.ownCommits += r.count;
        else scope.externalCommits += r.count;
        if (r.isPrivate) scope.privateCommits += r.count;
        else scope.publicCommits += r.count;
        if (r.repoFullName) byRepo.set(r.repoFullName, (byRepo.get(r.repoFullName) ?? 0) + r.count);
        break;
      case "pull_request":
        totals.pullRequests += 1;
        if ((r.metadata as { merged?: boolean }).merged) totals.mergedPullRequests += 1;
        bucket.pullRequests += 1;
        break;
      case "issue":
        totals.issues += 1;
        bucket.issues += 1;
        break;
      case "release":
        totals.releases += 1;
        bucket.releases += 1;
        timeline.push({ date: r.occurredAt.toISOString(), type: "release", repo: r.repoFullName, label: String((r.metadata as { tag?: string }).tag ?? "release") });
        break;
      case "repository_created":
        totals.repositoriesCreated += 1;
        timeline.push({ date: r.occurredAt.toISOString(), type: "repository_created", repo: r.repoFullName, label: "Repository created" });
        break;
    }
    series.set(key, bucket);
  }

  const recentlyMaintained = await db()
    .select({ name: schema.repositories.name, fullName: schema.repositories.fullName, pushedAt: schema.repositories.githubPushedAt, isDemo: schema.repositories.isDemo })
    .from(schema.repositories)
    .where(and(eq(schema.repositories.userId, userId), opts.publicOnly ? eq(schema.repositories.visibility, "public") : undefined))
    .orderBy(desc(schema.repositories.githubPushedAt))
    .limit(6);

  const hasDemo = rows.some((r) => (r.metadata as { demo?: boolean }).demo);
  const account = await getGitHubAccount(userId);

  return {
    range,
    totals,
    scope,
    series: [...series.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([bucket, v]) => ({ bucket, ...v })),
    topRepositories: [...byRepo.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([repo, commits]) => ({ repo, commits })),
    calendar,
    timeline: timeline.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20),
    recentlyMaintained,
    meta: {
      hasDemoData: hasDemo,
      githubConnected: Boolean(account),
      includesPrivate: Boolean(account?.privateReposAuthorized) && !opts.publicOnly,
      lastAggregatedAt: rows.length ? null : null,
    },
  };
}
export type ContributionSummary = Awaited<ReturnType<typeof getContributionSummary>>;

/** Short, evidence-backed highlight sentences for the portfolio. */
export function contributionHighlights(summary: ContributionSummary): string[] {
  const out: string[] = [];
  const t = summary.totals;
  if (t.commits) out.push(`${t.commits.toLocaleString("en-US")} commits in the last 12 months${summary.scope.externalCommits ? `, ${summary.scope.externalCommits.toLocaleString("en-US")} of them to repositories owned by others` : ""}.`);
  if (t.pullRequests) out.push(`${t.pullRequests} pull requests opened${t.mergedPullRequests ? ` (${t.mergedPullRequests} merged)` : ""}.`);
  if (t.releases) out.push(`${t.releases} release${t.releases > 1 ? "s" : ""} published.`);
  const top = summary.topRepositories[0];
  if (top) out.push(`Most active repository: ${top.repo} (${top.commits} commits).`);
  return out;
}
