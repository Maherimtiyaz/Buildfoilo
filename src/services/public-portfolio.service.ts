import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { projectContentSchema } from "@/schemas";
import { getProjectTechnologies } from "./project.service";
import { getTechnologyOverview } from "./technology.service";
import { contributionHighlights, getContributionSummary } from "./contribution.service";

async function findUserByUsername(username: string) {
  const [row] = await db()
    .select({ user: schema.users, portfolio: schema.portfolios })
    .from(schema.users)
    .innerJoin(schema.portfolios, eq(schema.portfolios.userId, schema.users.id))
    .where(sql`lower(${schema.users.username}) = lower(${username})`);
  return row ?? null;
}

/**
 * Everything a public portfolio page renders. Returns null when the portfolio
 * doesn't exist or isn't published — unless `viewerId` is the owner (preview).
 * Only published, non-hidden projects and public-repository activity are exposed.
 */
export async function getPublicPortfolio(username: string, viewerId?: string | null) {
  const row = await findUserByUsername(username);
  if (!row) return null;
  const isOwner = viewerId === row.user.id;
  if (!row.portfolio.published && !isOwner) return null;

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

  const { passwordHash: _ph, email: _email, ...publicUser } = row.user;
  return {
    isOwner,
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
export type PublicPortfolio = NonNullable<Awaited<ReturnType<typeof getPublicPortfolio>>>;

export async function getPublicProject(username: string, slug: string, viewerId?: string | null) {
  const row = await findUserByUsername(username);
  if (!row) return null;
  const isOwner = viewerId === row.user.id;
  if (!row.portfolio.published && !isOwner) return null;

  const [p] = await db()
    .select({ project: schema.projects, repo: schema.repositories })
    .from(schema.projects)
    .leftJoin(schema.repositories, eq(schema.repositories.id, schema.projects.repositoryId))
    .where(and(eq(schema.projects.userId, row.user.id), eq(schema.projects.slug, slug)));
  if (!p) return null;
  if ((!p.project.published || p.project.hidden) && !isOwner) return null;

  const [techs, notes] = await Promise.all([
    getProjectTechnologies([p.project.id]),
    db()
      .select()
      .from(schema.releaseNotes)
      .where(and(eq(schema.releaseNotes.projectId, p.project.id), eq(schema.releaseNotes.published, true)))
      .orderBy(desc(schema.releaseNotes.releaseDate)),
  ]);
  const { passwordHash: _ph, email: _email, ...publicUser } = row.user;
  return {
    isOwner,
    user: publicUser,
    portfolio: row.portfolio,
    project: { ...p.project, content: projectContentSchema.parse(p.project.content) },
    isDemo: p.repo?.isDemo ?? false,
    repository: p.repo ? { stars: p.repo.stars, license: p.repo.license, primaryLanguage: p.repo.primaryLanguage, visibility: p.repo.visibility } : null,
    technologies: techs,
    releaseNotes: notes,
  };
}

export async function listPublishedPortfolios() {
  return db()
    .select({ username: schema.users.username, updatedAt: schema.portfolios.updatedAt, userId: schema.users.id })
    .from(schema.portfolios)
    .innerJoin(schema.users, eq(schema.users.id, schema.portfolios.userId))
    .where(eq(schema.portfolios.published, true))
    .limit(50_000);
}

export async function listPublishedProjectSlugs(userId: string) {
  return db()
    .select({ slug: schema.projects.slug, updatedAt: schema.projects.updatedAt })
    .from(schema.projects)
    .where(and(eq(schema.projects.userId, userId), eq(schema.projects.published, true), eq(schema.projects.hidden, false)));
}
