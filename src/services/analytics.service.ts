import "server-only";
import { and, count, desc, eq, gte, isNotNull, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { DateRange } from "@/schemas";
import { rangeStart } from "@/features/contributions/range";

/**
 * Privacy-conscious analytics: one row per page view with the event type, the
 * referrer *hostname* and a timestamp. No IP addresses, user agents, cookies
 * or full URLs are stored.
 */
export async function recordView(input: { username: string; projectSlug?: string; referrer?: string; ownHost: string | null }) {
  const [row] = await db()
    .select({ portfolioId: schema.portfolios.id, userId: schema.users.id, published: schema.portfolios.published })
    .from(schema.users)
    .innerJoin(schema.portfolios, eq(schema.portfolios.userId, schema.users.id))
    .where(sql`lower(${schema.users.username}) = lower(${input.username})`);
  if (!row?.published) return false;

  let projectId: string | null = null;
  if (input.projectSlug) {
    const [p] = await db()
      .select({ id: schema.projects.id })
      .from(schema.projects)
      .where(and(eq(schema.projects.userId, row.userId), eq(schema.projects.slug, input.projectSlug), eq(schema.projects.published, true)));
    if (!p) return false;
    projectId = p.id;
  }

  let referrerHost: string | null = null;
  if (input.referrer) {
    try {
      const host = new URL(input.referrer).hostname.toLowerCase();
      referrerHost = host && host !== input.ownHost ? host.slice(0, 255) : null;
    } catch {
      referrerHost = null;
    }
  }

  await db().insert(schema.analyticsEvents).values({
    portfolioId: row.portfolioId,
    projectId,
    eventType: projectId ? "project_view" : "portfolio_view",
    referrerHost,
  });
  return true;
}

export async function getAnalyticsSummary(userId: string, range: DateRange) {
  const [portfolio] = await db().select().from(schema.portfolios).where(eq(schema.portfolios.userId, userId));
  if (!portfolio) return null;
  const start = rangeStart(range);
  const where = and(eq(schema.analyticsEvents.portfolioId, portfolio.id), start ? gte(schema.analyticsEvents.occurredAt, start) : undefined);

  const day = sql<string>`to_char(date_trunc('day', ${schema.analyticsEvents.occurredAt} at time zone 'UTC'), 'YYYY-MM-DD')`;
  const [totals, daily, topProjects, referrers] = await Promise.all([
    db()
      .select({ eventType: schema.analyticsEvents.eventType, n: count() })
      .from(schema.analyticsEvents)
      .where(where)
      .groupBy(schema.analyticsEvents.eventType),
    db()
      .select({
        day,
        portfolio: sql<number>`count(*) filter (where ${schema.analyticsEvents.eventType} = 'portfolio_view')`.mapWith(Number),
        projects: sql<number>`count(*) filter (where ${schema.analyticsEvents.eventType} = 'project_view')`.mapWith(Number),
      })
      .from(schema.analyticsEvents)
      .where(where)
      .groupBy(day)
      .orderBy(day),
    db()
      .select({ projectId: schema.projects.id, title: schema.projects.title, slug: schema.projects.slug, n: count() })
      .from(schema.analyticsEvents)
      .innerJoin(schema.projects, eq(schema.projects.id, schema.analyticsEvents.projectId))
      .where(where)
      .groupBy(schema.projects.id, schema.projects.title, schema.projects.slug)
      .orderBy(desc(count()))
      .limit(8),
    db()
      .select({ host: schema.analyticsEvents.referrerHost, n: count() })
      .from(schema.analyticsEvents)
      .where(and(where, isNotNull(schema.analyticsEvents.referrerHost)))
      .groupBy(schema.analyticsEvents.referrerHost)
      .orderBy(desc(count()))
      .limit(8),
  ]);

  const portfolioViews = Number(totals.find((t) => t.eventType === "portfolio_view")?.n ?? 0);
  const projectViews = Number(totals.find((t) => t.eventType === "project_view")?.n ?? 0);
  return {
    range,
    published: portfolio.published,
    portfolioViews,
    projectViews,
    daily,
    topProjects: topProjects.map((p) => ({ ...p, n: Number(p.n) })),
    referrers: referrers.map((r) => ({ host: r.host!, n: Number(r.n) })),
  };
}
