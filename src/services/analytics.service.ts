import "server-only";
import { and, eq, sql } from "drizzle-orm";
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

/** Raw events older than this are rolled up into daily counts and deleted. */
export const RAW_EVENT_RETENTION_DAYS = 90;

type Row = Record<string, unknown>;
const rowsOf = (r: unknown): Row[] => (Array.isArray(r) ? (r as Row[]) : ((r as { rows?: Row[] }).rows ?? []));

/**
 * Roll raw events older than the retention window (aligned to UTC midnight)
 * into analytics_daily, then delete them, atomically. Re-running is safe:
 * counts merge into existing buckets.
 */
export async function rollupAnalytics(now = new Date(), retentionDays = RAW_EVENT_RETENTION_DAYS): Promise<{ rolledUp: number }> {
  const cutoff = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - retentionDays));
  const cutoffIso = cutoff.toISOString();
  return db().transaction(async (tx) => {
    await tx.execute(sql`
      insert into ${schema.analyticsDaily} (portfolio_id, project_id, day, event_type, referrer_host, count)
      select portfolio_id, project_id, (occurred_at at time zone 'UTC')::date, event_type, referrer_host, count(*)::int
      from ${schema.analyticsEvents}
      where occurred_at < ${cutoffIso}::timestamptz
      group by 1, 2, 3, 4, 5
      on conflict (portfolio_id, day, event_type, coalesce(project_id, '00000000-0000-0000-0000-000000000000'::uuid), coalesce(referrer_host, ''))
      do update set count = ${schema.analyticsDaily}.count + excluded.count`);
    const deleted = await tx.execute(sql`delete from ${schema.analyticsEvents} where occurred_at < ${cutoffIso}::timestamptz returning id`);
    return { rolledUp: rowsOf(deleted).length };
  });
}

/**
 * Portfolio analytics over a date range. Reads recent raw events and older
 * daily rollups through one combined source, so totals are identical before
 * and after a rollup.
 */
export async function getAnalyticsSummary(userId: string, range: DateRange) {
  const [portfolio] = await db().select().from(schema.portfolios).where(eq(schema.portfolios.userId, userId));
  if (!portfolio) return null;
  const start = rangeStart(range);
  const startDay = start ? start.toISOString().slice(0, 10) : "0001-01-01";

  // Unified source: one row per (day, event, project, referrer) with a count.
  const source = sql`(
    select (occurred_at at time zone 'UTC')::date as day, event_type, project_id, referrer_host, count(*)::int as n
      from ${schema.analyticsEvents}
      where portfolio_id = ${portfolio.id} and (occurred_at at time zone 'UTC')::date >= ${startDay}::date
      group by 1, 2, 3, 4
    union all
    select day, event_type, project_id, referrer_host, count as n
      from ${schema.analyticsDaily}
      where portfolio_id = ${portfolio.id} and day >= ${startDay}::date
  ) as e`;

  const [totals, daily, topProjects, referrers] = await Promise.all([
    db().execute(sql`select event_type, sum(n)::int as n from ${source} group by event_type`),
    db().execute(sql`
      select to_char(day, 'YYYY-MM-DD') as day,
             coalesce(sum(n) filter (where event_type = 'portfolio_view'), 0)::int as portfolio,
             coalesce(sum(n) filter (where event_type = 'project_view'), 0)::int as projects
      from ${source} group by day order by day`),
    db().execute(sql`
      select p.id as project_id, p.title, p.slug, sum(e.n)::int as n
      from ${source} join ${schema.projects} p on p.id = e.project_id
      group by p.id, p.title, p.slug order by n desc limit 8`),
    db().execute(sql`
      select referrer_host as host, sum(n)::int as n from ${source}
      where referrer_host is not null group by referrer_host order by n desc limit 8`),
  ]);

  const total = (type: string) => Number(rowsOf(totals).find((t) => t.event_type === type)?.n ?? 0);
  return {
    range,
    published: portfolio.published,
    portfolioViews: total("portfolio_view"),
    projectViews: total("project_view"),
    daily: rowsOf(daily).map((d) => ({ day: String(d.day), portfolio: Number(d.portfolio), projects: Number(d.projects) })),
    topProjects: rowsOf(topProjects).map((p) => ({ projectId: String(p.project_id), title: String(p.title), slug: String(p.slug), n: Number(p.n) })),
    referrers: rowsOf(referrers).map((r) => ({ host: String(r.host), n: Number(r.n) })),
  };
}
