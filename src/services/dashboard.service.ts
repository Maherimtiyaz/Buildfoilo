import "server-only";
import { and, count, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { User } from "@/lib/db/schema";
import { getGitHubAccount } from "./github.service";
import { ensurePortfolio } from "./portfolio.service";

export async function getOverview(user: User) {
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const [account, portfolio, [repos], [projects], [analyses], [views], [edited]] = await Promise.all([
    getGitHubAccount(user.id),
    ensurePortfolio(user.id),
    db()
      .select({ total: count(), demo: sql<number>`count(*) filter (where ${schema.repositories.isDemo})`.mapWith(Number) })
      .from(schema.repositories)
      .where(eq(schema.repositories.userId, user.id)),
    db()
      .select({
        total: count(),
        published: sql<number>`count(*) filter (where ${schema.projects.published})`.mapWith(Number),
        featured: sql<number>`count(*) filter (where ${schema.projects.featured})`.mapWith(Number),
      })
      .from(schema.projects)
      .where(eq(schema.projects.userId, user.id)),
    db()
      .select({ completed: sql<number>`count(*) filter (where ${schema.projectAnalyses.status} = 'completed')`.mapWith(Number) })
      .from(schema.projectAnalyses)
      .innerJoin(schema.repositories, eq(schema.repositories.id, schema.projectAnalyses.repositoryId))
      .where(eq(schema.repositories.userId, user.id)),
    db()
      .select({ n: count() })
      .from(schema.analyticsEvents)
      .innerJoin(schema.portfolios, eq(schema.portfolios.id, schema.analyticsEvents.portfolioId))
      .where(and(eq(schema.portfolios.userId, user.id), gte(schema.analyticsEvents.occurredAt, since))),
    db()
      .select({ n: count() })
      .from(schema.projects)
      .where(and(eq(schema.projects.userId, user.id), sql`${schema.projects.content}->'sections' @> '[{"userEdited": true}]'::jsonb`)),
  ]);

  const steps = [
    { key: "account", label: "Create your account", done: true, href: "/dashboard/settings" },
    { key: "github", label: "Connect GitHub", done: Boolean(account) || (repos?.total ?? 0) > 0, href: "/dashboard/settings#github" },
    { key: "select", label: "Select your projects", done: (projects?.total ?? 0) > 0, href: "/dashboard/projects?tab=repositories" },
    { key: "analyze", label: "Run AI analysis", done: (analyses?.completed ?? 0) > 0, href: "/dashboard/projects?tab=repositories" },
    { key: "review", label: "Review & edit a case study", done: (edited?.n ?? 0) > 0 || (projects?.published ?? 0) > 0, href: "/dashboard/projects" },
    { key: "customize", label: "Customize your portfolio", done: Boolean(user.headline || user.bio), href: "/dashboard/portfolio" },
    { key: "publish", label: "Publish & share", done: portfolio.published, href: "/dashboard/portfolio" },
  ];

  return {
    account,
    portfolio,
    steps,
    stats: {
      repositories: repos?.total ?? 0,
      demoRepositories: repos?.demo ?? 0,
      projects: projects?.total ?? 0,
      published: projects?.published ?? 0,
      featured: projects?.featured ?? 0,
      analyzed: analyses?.completed ?? 0,
      views30d: Number(views?.n ?? 0),
    },
  };
}
