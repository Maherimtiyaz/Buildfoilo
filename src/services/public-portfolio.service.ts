import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { projectContentSchema } from "@/schemas";
import { getProjectTechnologies } from "./project.service";
import { getTechnologyOverview } from "./technology.service";
import { contributionHighlights, getContributionSummary } from "./contribution.service";
import { cachedPublic, portfolioTag } from "@/lib/cache";

async function findUserByUsername(username: string) {
  const [row] = await db()
    .select({ user: schema.users, portfolio: schema.portfolios })
    .from(schema.users)
    .innerJoin(schema.portfolios, eq(schema.portfolios.userId, schema.users.id))
    .where(sql`lower(${schema.users.username}) = lower(${username})`);
  return row ?? null;
}

/** Everything a public portfolio page renders, regardless of who is viewing. */
async function loadPortfolio(username: string) {
  const row = await findUserByUsername(username);
  if (!row) return null;

  const sections = await db()
    .select()
    .from(schema.portfolioSections)
    .where(eq(schema.portfolioSections.portfolioId, row.portfolio.id))
    .orderBy(asc(schema.portfolioSections.displayOrder));

  const projects = await db()
    .select({ project: schema.projects, repo: schema.repositories })
    .from(schema.projects)
    .leftJoin(schema.repositories, eq(schema.repositories.id, schema.projects.repositoryId))
    .where(and(eq(schema.projects.userId, row.user.id), eq(schema.projects.published, true), eq(schema.projects.hidden, false)))
    .orderBy(desc(schema.projects.featured), asc(schema.projects.displayOrder));
  const techs = await getProjectTechnologies(projects.map((p) => p.project.id));

  const [stack, contributions] = await Promise.all([
    getTechnologyOverview(row.user.id, { publishedOnly: true }),
    getContributionSummary(row.user.id, "12m", { publicOnly: true }),
  ]);

  const { passwordHash: _ph, email: _email, emailVerifiedAt: _ev, ...publicUser } = row.user;
  return {
    user: publicUser,
    portfolio: row.portfolio,
    sections,
    projects: projects.map((p) => ({
      id: p.project.id,
      title: p.project.title,
      slug: p.project.slug,
      shortDescription: p.project.shortDescription,
      featured: p.project.featured,
      githubUrl: p.project.githubUrl,
      liveUrl: p.project.liveUrl,
      screenshots: p.project.screenshots,
      isDemo: p.repo?.isDemo ?? false,
      stars: p.repo?.stars ?? null,
      technologies: techs.filter((t) => t.projectId === p.project.id).map((t) => t.name),
    })),
    stack,
    contributions,
    highlights: contributionHighlights(contributions),
  };
}

/**
 * Public portfolio data. Anonymous views are served from Next's data cache
 * (invalidated by `invalidatePublicPortfolio` on every relevant write, with
 * a 10-minute backstop). The owner always gets a fresh read, so edits and
 * unpublished previews show immediately. Returns null when the portfolio
 * doesn't exist or isn't published, unless the viewer is its owner.
 */
export async function getPublicPortfolio(username: string, viewerId?: string | null) {
  const cached = await cachedPublic(["portfolio", username.toLowerCase()], [portfolioTag(username)], () => loadPortfolio(username));
  if (!cached) return null;
  const isOwner = Boolean(viewerId && viewerId === cached.user.id);
  if (isOwner) {
    const fresh = await loadPortfolio(username);
    return fresh ? { isOwner: true, ...fresh } : null;
  }
  if (!cached.portfolio.published) return null;
  return { isOwner: false, ...cached };
}
export type PublicPortfolio = NonNullable<Awaited<ReturnType<typeof getPublicPortfolio>>>;

async function loadProject(username: string, slug: string) {
  const row = await findUserByUsername(username);
  if (!row) return null;
  const [p] = await db()
    .select({ project: schema.projects, repo: schema.repositories })
    .from(schema.projects)
    .leftJoin(schema.repositories, eq(schema.repositories.id, schema.projects.repositoryId))
    .where(and(eq(schema.projects.userId, row.user.id), eq(schema.projects.slug, slug)));
  if (!p) return null;

  const [techs, notes] = await Promise.all([
    getProjectTechnologies([p.project.id]),
    db()
      .select()
      .from(schema.releaseNotes)
      .where(and(eq(schema.releaseNotes.projectId, p.project.id), eq(schema.releaseNotes.published, true)))
      .orderBy(desc(schema.releaseNotes.releaseDate)),
  ]);
  const { passwordHash: _ph, email: _email, emailVerifiedAt: _ev, ...publicUser } = row.user;
  return {
    user: publicUser,
    portfolio: row.portfolio,
    project: { ...p.project, content: projectContentSchema.parse(p.project.content) },
    isDemo: p.repo?.isDemo ?? false,
    repository: p.repo ? { stars: p.repo.stars, license: p.repo.license, primaryLanguage: p.repo.primaryLanguage, visibility: p.repo.visibility } : null,
    technologies: techs,
    releaseNotes: notes,
  };
}

/** Same caching rules as getPublicPortfolio. Hidden or unpublished projects are visible to the owner only. */
export async function getPublicProject(username: string, slug: string, viewerId?: string | null) {
  const cached = await cachedPublic(["project", username.toLowerCase(), slug], [portfolioTag(username)], () => loadProject(username, slug));
  if (!cached) return null;
  if (viewerId && viewerId === cached.user.id) {
    const fresh = await loadProject(username, slug);
    return fresh ? { isOwner: true, ...fresh } : null;
  }
  if (!cached.portfolio.published || !cached.project.published || cached.project.hidden) return null;
  return { isOwner: false, ...cached };
}

/** Maximum URLs per sitemap file (the protocol allows 50,000; leave headroom). */
export const SITEMAP_CHUNK = 45_000;

/** Number of public URLs (published portfolios + their published, visible projects), in one query. */
export async function countPublicUrls(): Promise<number> {
  const [row] = await db().execute<{ n: string | number }>(sql`
    select (select count(*) from ${schema.portfolios} where ${schema.portfolios.published})
         + (select count(*) from ${schema.projects} p join ${schema.portfolios} pf on pf.user_id = p.user_id
            where pf.published and p.published and not p.hidden) as n`).then((r) => (Array.isArray(r) ? r : (r as { rows: { n: string | number }[] }).rows));
  return Number(row?.n ?? 0);
}

/**
 * One page of public URLs for the sitemap, in a single query regardless of
 * how many portfolios exist (stable order: username, then project slug).
 */
export async function listPublicUrls(offset: number, limit: number): Promise<{ username: string; slug: string | null; updatedAt: Date }[]> {
  const result = await db().execute<{ username: string; slug: string | null; updated_at: string | Date }>(sql`
    select u.username, null::text as slug, pf.updated_at
      from ${schema.portfolios} pf join ${schema.users} u on u.id = pf.user_id
      where pf.published
    union all
    select u.username, p.slug, p.updated_at
      from ${schema.projects} p
      join ${schema.portfolios} pf on pf.user_id = p.user_id
      join ${schema.users} u on u.id = p.user_id
      where pf.published and p.published and not p.hidden
    order by 1, 2 nulls first
    offset ${offset} limit ${limit}`);
  const rows = Array.isArray(result) ? result : (result as { rows: { username: string; slug: string | null; updated_at: string | Date }[] }).rows;
  return rows.map((r) => ({ username: r.username, slug: r.slug, updatedAt: new Date(r.updated_at) }));
}
