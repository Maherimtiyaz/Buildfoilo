import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { NON_PROGRAMMING_LANGUAGES } from "@/features/analysis/tech-catalog";
import { getProjectTechnologies } from "./project.service";
import { invalidatePublicPortfolio } from "@/lib/cache";

/**
 * Technology overview across a user's projects. These are counts of where a
 * technology was detected — not a measure of skill — and the UI labels them so.
 */
export async function getTechnologyOverview(userId: string, opts: { publishedOnly?: boolean } = {}) {
  const projects = await db()
    .select({
      id: schema.projects.id,
      title: schema.projects.title,
      slug: schema.projects.slug,
      repositoryId: schema.projects.repositoryId,
      pushedAt: schema.repositories.githubPushedAt,
      languages: schema.repositories.languages,
    })
    .from(schema.projects)
    .leftJoin(schema.repositories, eq(schema.repositories.id, schema.projects.repositoryId))
    .where(
      and(
        eq(schema.projects.userId, userId),
        opts.publishedOnly ? eq(schema.projects.published, true) : undefined,
        opts.publishedOnly ? eq(schema.projects.hidden, false) : undefined,
      ),
    )
    .orderBy(desc(schema.repositories.githubPushedAt));

  const techs = await getProjectTechnologies(projects.map((p) => p.id));

  const usage = new Map<string, { name: string; category: string; projects: string[]; highlighted: boolean; verified: boolean; lastUsed: number }>();
  for (const t of techs) {
    const project = projects.find((p) => p.id === t.projectId);
    const entry = usage.get(t.name) ?? { name: t.name, category: t.category, projects: [], highlighted: false, verified: false, lastUsed: 0 };
    entry.projects.push(project?.title ?? "");
    entry.highlighted ||= t.highlighted;
    entry.verified ||= t.source !== "ai";
    entry.lastUsed = Math.max(entry.lastUsed, project?.pushedAt?.getTime() ?? 0);
    usage.set(t.name, entry);
  }
  const all = [...usage.values()].sort((a, b) => b.projects.length - a.projects.length || a.name.localeCompare(b.name));

  // Language bytes across the repositories behind these projects.
  const langBytes = new Map<string, number>();
  for (const p of projects) {
    for (const [lang, bytes] of Object.entries(p.languages ?? {})) {
      if (NON_PROGRAMMING_LANGUAGES.has(lang)) continue;
      langBytes.set(lang, (langBytes.get(lang) ?? 0) + bytes);
    }
  }
  const totalBytes = [...langBytes.values()].reduce((a, b) => a + b, 0) || 1;
  const languages = [...langBytes.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, bytes]) => ({ name, bytes, share: bytes / totalBytes }));

  const byCategory: Record<string, typeof all> = {};
  for (const t of all) (byCategory[t.category] ??= []).push(t);

  const recent = [...all].filter((t) => t.lastUsed > 0).sort((a, b) => b.lastUsed - a.lastUsed).slice(0, 10);

  return {
    projectCount: projects.length,
    technologies: all,
    byCategory,
    languages,
    recent,
    highlighted: all.filter((t) => t.highlighted),
    matrix: projects.slice(0, 12).map((p) => ({ project: p.title, slug: p.slug, technologies: techs.filter((t) => t.projectId === p.id).map((t) => t.name) })),
  };
}
export type TechnologyOverview = Awaited<ReturnType<typeof getTechnologyOverview>>;

export async function setHighlightedTechnologies(userId: string, names: string[]) {
  const projectIds = (await db().select({ id: schema.projects.id }).from(schema.projects).where(eq(schema.projects.userId, userId))).map((p) => p.id);
  if (!projectIds.length) return;
  const wanted = names.map((n) => n.toLowerCase());
  const wantedIds = db()
    .select({ id: schema.technologies.id })
    .from(schema.technologies)
    .where(inArray(sql`lower(${schema.technologies.name})`, wanted.length ? wanted : [""]));
  await db()
    .update(schema.projectTechnologies)
    .set({ highlighted: sql`${schema.projectTechnologies.technologyId} in ${wantedIds}` })
    .where(inArray(schema.projectTechnologies.projectId, projectIds));
  await invalidatePublicPortfolio(userId);
}
