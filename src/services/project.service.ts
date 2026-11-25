import "server-only";
import { and, asc, desc, eq, inArray, max, ne, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { Project, Repository, TechCategory } from "@/lib/db/schema";
import { ApiError, notFound } from "@/lib/http";
import type { CaseStudy } from "@/schemas/case-study";
import { projectContentSchema, SECTION_TITLES, type ProjectContent, type ProjectUpdate, type Tone } from "@/schemas";
import { caseStudyToSections, mergeGeneratedSections, sectionId, slugify } from "@/features/projects/content";
import { getOwnedRepositories, isAnalysisStale } from "./repository.service";
import { invalidatePublicPortfolio } from "@/lib/cache";

async function uniqueSlug(userId: string, base: string, exceptId?: string): Promise<string> {
  const root = slugify(base);
  for (let i = 0; i < 100; i++) {
    const candidate = i === 0 ? root : `${root.slice(0, 74)}-${i + 1}`;
    const [hit] = await db()
      .select({ id: schema.projects.id })
      .from(schema.projects)
      .where(and(eq(schema.projects.userId, userId), eq(schema.projects.slug, candidate), exceptId ? ne(schema.projects.id, exceptId) : undefined));
    if (!hit) return candidate;
  }
  return `${root.slice(0, 70)}-${Date.now().toString(36)}`;
}

function titleFromRepoName(name: string) {
  return name.replace(/[-_.]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim();
}

function initialContent(repo: Repository): ProjectContent {
  return {
    version: 1,
    dismissedKinds: [],
    sections: [
      {
        id: sectionId("overview"),
        kind: "overview",
        title: SECTION_TITLES.overview,
        body: repo.description ?? "",
        visible: true,
        userEdited: false,
        source: "heuristic",
        basis: "verified",
        evidence: repo.description ? ["GitHub repository description"] : [],
        pendingSuggestion: null,
      },
    ],
  };
}

export async function ensureProjectForRepository(userId: string, repo: Repository, cs?: CaseStudy): Promise<Project> {
  const [existing] = await db().select().from(schema.projects).where(eq(schema.projects.repositoryId, repo.id));
  if (existing) return existing;
  const title = cs?.projectTitle || titleFromRepoName(repo.name);
  const [{ value: maxOrder } = { value: null }] = await db()
    .select({ value: max(schema.projects.displayOrder) })
    .from(schema.projects)
    .where(eq(schema.projects.userId, userId));
  const [project] = await db()
    .insert(schema.projects)
    .values({
      userId,
      repositoryId: repo.id,
      title,
      slug: await uniqueSlug(userId, repo.name),
      shortDescription: cs?.shortDescription || repo.description,
      content: initialContent(repo),
      // Demo repositories point at a GitHub org that doesn't exist; don't render a dead link.
      githubUrl: repo.isDemo ? null : repo.repositoryUrl,
      liveUrl: repo.homepageUrl,
      displayOrder: (maxOrder ?? -1) + 1,
    })
    .onConflictDoNothing()
    .returning();
  if (project) return project;
  const [again] = await db().select().from(schema.projects).where(eq(schema.projects.repositoryId, repo.id));
  return again!;
}

export async function importRepositoriesAsProjects(userId: string, repositoryIds: string[]): Promise<Project[]> {
  const repos = await getOwnedRepositories(userId, repositoryIds);
  const out: Project[] = [];
  for (const repo of repos) {
    await db().update(schema.repositories).set({ selected: true }).where(eq(schema.repositories.id, repo.id));
    out.push(await ensureProjectForRepository(userId, repo));
  }
  return out;
}

/**
 * Merge a new case study into a project without overwriting user edits.
 * Title/short description are only replaced while they still hold the
 * auto-generated values (i.e. the user never changed them).
 */
export async function applyCaseStudyToProject(projectId: string, cs: CaseStudy, source: "ai" | "heuristic", tone: Tone) {
  const [project] = await db().select().from(schema.projects).where(eq(schema.projects.id, projectId));
  if (!project) throw new Error("Project not found");
  const [repo] = project.repositoryId
    ? await db().select().from(schema.repositories).where(eq(schema.repositories.id, project.repositoryId))
    : [];

  const existing = projectContentSchema.parse(project.content);
  const neverEdited = existing.sections.every((s) => !s.userEdited);
  const merged = mergeGeneratedSections(neverEdited ? { ...existing, sections: [] } : existing, caseStudyToSections(cs, source));
  // Keep custom sections when replacing an untouched generated set.
  if (neverEdited) merged.sections.push(...existing.sections.filter((s) => s.kind === "custom"));

  const autoTitle = repo ? titleFromRepoName(repo.name) : project.title;
  const titleIsAuto = project.title === autoTitle || neverEdited;
  const descIsAuto = !project.shortDescription || project.shortDescription === repo?.description || neverEdited;

  await db()
    .update(schema.projects)
    .set({
      content: merged,
      tone,
      ...(titleIsAuto && cs.projectTitle ? { title: cs.projectTitle } : {}),
      ...(descIsAuto && cs.shortDescription ? { shortDescription: cs.shortDescription } : {}),
    })
    .where(eq(schema.projects.id, projectId));

  await syncProjectTechnologies(
    projectId,
    cs.technologyStack.map((t) => ({
      name: t.name,
      category: t.category,
      source: t.basis === "verified" ? ("detected" as const) : ("ai" as const),
      confidence: t.basis === "verified" ? 1 : 0.6,
      evidence: t.evidence[0] ?? null,
    })),
  );
  await invalidatePublicPortfolio(project.userId);
}

async function upsertTechnology(name: string, category: TechCategory) {
  return (await upsertTechnologies([{ name, category }]))[0]!;
}

/** Insert missing technologies in one statement and return all of them (case-insensitive names). */
async function upsertTechnologies(items: { name: string; category: TechCategory }[]) {
  if (!items.length) return [];
  // First spelling wins ("React" over a later "react").
  const firstByName = new Map<string, { name: string; category: TechCategory }>();
  for (const i of items) if (!firstByName.has(i.name.toLowerCase())) firstByName.set(i.name.toLowerCase(), i);
  const unique = [...firstByName.values()];
  await db().insert(schema.technologies).values(unique).onConflictDoNothing();
  const lowered = unique.map((i) => i.name.toLowerCase());
  const rows = await db()
    .select()
    .from(schema.technologies)
    .where(inArray(sql`lower(${schema.technologies.name})`, lowered));
  const byName = new Map(rows.map((r) => [r.name.toLowerCase(), r]));
  return unique.map((i) => byName.get(i.name.toLowerCase())!).filter(Boolean);
}

/** Replace detected/AI technologies; user-added ones and highlight flags survive. */
export async function syncProjectTechnologies(
  projectId: string,
  techs: { name: string; category: TechCategory; source: "detected" | "ai"; confidence: number; evidence: string | null }[],
) {
  const current = await db().select().from(schema.projectTechnologies).where(eq(schema.projectTechnologies.projectId, projectId));
  const highlighted = new Set(current.filter((c) => c.highlighted).map((c) => c.technologyId));
  const userOwned = new Set(current.filter((c) => c.source === "user").map((c) => c.technologyId));

  const rows = await upsertTechnologies(techs.map((t) => ({ name: t.name, category: t.category })));
  const idByName = new Map(rows.map((r) => [r.name.toLowerCase(), r.id]));
  const seen = new Set<string>();
  const values = techs.flatMap((t) => {
    const technologyId = idByName.get(t.name.toLowerCase());
    if (!technologyId || seen.has(technologyId) || userOwned.has(technologyId)) return [];
    seen.add(technologyId);
    return [{ projectId, technologyId, source: t.source, confidence: t.confidence, evidence: t.evidence, highlighted: highlighted.has(technologyId) }];
  });

  await db().transaction(async (tx) => {
    await tx
      .delete(schema.projectTechnologies)
      .where(and(eq(schema.projectTechnologies.projectId, projectId), inArray(schema.projectTechnologies.source, ["detected", "ai"])));
    if (values.length) await tx.insert(schema.projectTechnologies).values(values);
  });
}

/* ----------------------------------------------------------------- queries */

export async function getProjectTechnologies(projectIds: string[]) {
  if (!projectIds.length) return [];
  return db()
    .select({
      projectId: schema.projectTechnologies.projectId,
      name: schema.technologies.name,
      category: schema.technologies.category,
      source: schema.projectTechnologies.source,
      confidence: schema.projectTechnologies.confidence,
      evidence: schema.projectTechnologies.evidence,
      highlighted: schema.projectTechnologies.highlighted,
    })
    .from(schema.projectTechnologies)
    .innerJoin(schema.technologies, eq(schema.technologies.id, schema.projectTechnologies.technologyId))
    .where(inArray(schema.projectTechnologies.projectId, projectIds))
    .orderBy(asc(schema.technologies.name));
}

export async function listProjects(userId: string) {
  const rows = await db()
    .select({ project: schema.projects, repo: schema.repositories })
    .from(schema.projects)
    .leftJoin(schema.repositories, eq(schema.repositories.id, schema.projects.repositoryId))
    .where(eq(schema.projects.userId, userId))
    .orderBy(asc(schema.projects.displayOrder), desc(schema.projects.updatedAt));
  const techs = await getProjectTechnologies(rows.map((r) => r.project.id));
  const repoIds = rows.map((r) => r.repo?.id).filter((x): x is string => Boolean(x));
  const lastAnalyzed = repoIds.length
    ? await db()
        .select({ repositoryId: schema.projectAnalyses.repositoryId, analyzedAt: max(schema.projectAnalyses.analyzedAt) })
        .from(schema.projectAnalyses)
        .where(and(inArray(schema.projectAnalyses.repositoryId, repoIds), eq(schema.projectAnalyses.status, "completed")))
        .groupBy(schema.projectAnalyses.repositoryId)
    : [];
  const analyzedAtByRepo = new Map(lastAnalyzed.map((a) => [a.repositoryId, a.analyzedAt]));
  return rows.map((r) => ({
    ...r.project,
    repository: r.repo,
    analysisStale: r.repo ? isAnalysisStale(r.repo.githubPushedAt, analyzedAtByRepo.get(r.repo.id) ?? null) : false,
    technologies: techs.filter((t) => t.projectId === r.project.id),
  }));
}

export async function getProjectForUser(userId: string, projectId: string) {
  const [row] = await db()
    .select({ project: schema.projects, repo: schema.repositories })
    .from(schema.projects)
    .leftJoin(schema.repositories, eq(schema.repositories.id, schema.projects.repositoryId))
    .where(and(eq(schema.projects.id, projectId), eq(schema.projects.userId, userId)));
  if (!row) return null;
  const [technologies, releases, notes, analyses] = await Promise.all([
    getProjectTechnologies([projectId]),
    row.repo
      ? db().select().from(schema.releases).where(eq(schema.releases.repositoryId, row.repo.id)).orderBy(desc(schema.releases.publishedAt)).limit(20)
      : Promise.resolve([]),
    db().select().from(schema.releaseNotes).where(eq(schema.releaseNotes.projectId, projectId)).orderBy(desc(schema.releaseNotes.releaseDate)),
    row.repo
      ? db()
          .select({
            id: schema.projectAnalyses.id,
            status: schema.projectAnalyses.status,
            model: schema.projectAnalyses.model,
            confidence: schema.projectAnalyses.confidence,
            error: schema.projectAnalyses.error,
            analyzedAt: schema.projectAnalyses.analyzedAt,
            jobId: schema.projectAnalyses.jobId,
            notes: sql<string | null>`${schema.projectAnalyses.generatedContent}->'confidence'->>'notes'`,
          })
          .from(schema.projectAnalyses)
          .where(eq(schema.projectAnalyses.repositoryId, row.repo.id))
          .orderBy(desc(schema.projectAnalyses.createdAt))
          .limit(1)
      : Promise.resolve([]),
  ]);
  return {
    ...row.project,
    content: projectContentSchema.parse(row.project.content),
    repository: row.repo,
    technologies,
    releases,
    releaseNotes: notes,
    latestAnalysis: analyses[0]
      ? { ...analyses[0], stale: analyses[0].status === "completed" && isAnalysisStale(row.repo?.githubPushedAt ?? null, analyses[0].analyzedAt) }
      : null,
  };
}
export type ProjectDetail = NonNullable<Awaited<ReturnType<typeof getProjectForUser>>>;

export async function updateProject(userId: string, projectId: string, input: ProjectUpdate) {
  const [project] = await db()
    .select()
    .from(schema.projects)
    .where(and(eq(schema.projects.id, projectId), eq(schema.projects.userId, userId)));
  if (!project) throw notFound("Project");

  const { customTechnologies, highlightedTechnologies, ...fields } = input;
  if (Object.keys(fields).length) {
    await db().update(schema.projects).set(fields).where(eq(schema.projects.id, projectId));
  }

  if (customTechnologies) {
    const current = await getProjectTechnologies([projectId]);
    const wanted = new Map(customTechnologies.map((n) => [n.toLowerCase(), n]));
    // Remove user-added techs no longer listed.
    const userRows = await db()
      .select({ technologyId: schema.projectTechnologies.technologyId, name: schema.technologies.name })
      .from(schema.projectTechnologies)
      .innerJoin(schema.technologies, eq(schema.technologies.id, schema.projectTechnologies.technologyId))
      .where(and(eq(schema.projectTechnologies.projectId, projectId), eq(schema.projectTechnologies.source, "user")));
    for (const row of userRows) {
      if (!wanted.has(row.name.toLowerCase())) {
        await db()
          .delete(schema.projectTechnologies)
          .where(and(eq(schema.projectTechnologies.projectId, projectId), eq(schema.projectTechnologies.technologyId, row.technologyId)));
      }
    }
    for (const [lower, name] of wanted) {
      if (current.some((c) => c.name.toLowerCase() === lower)) continue;
      const tech = await upsertTechnology(name, "tools");
      await db()
        .insert(schema.projectTechnologies)
        .values({ projectId, technologyId: tech.id, source: "user", confidence: 1, evidence: "Added by you" })
        .onConflictDoNothing();
    }
  }

  if (highlightedTechnologies) {
    const wanted = highlightedTechnologies.map((n) => n.toLowerCase());
    const wantedIds = db()
      .select({ id: schema.technologies.id })
      .from(schema.technologies)
      .where(inArray(sql`lower(${schema.technologies.name})`, wanted.length ? wanted : [""]));
    await db()
      .update(schema.projectTechnologies)
      .set({ highlighted: sql`${schema.projectTechnologies.technologyId} in ${wantedIds}` })
      .where(eq(schema.projectTechnologies.projectId, projectId));
  }
  await invalidatePublicPortfolio(userId);
  return getProjectForUser(userId, projectId);
}

export async function setProjectPublished(userId: string, projectId: string, published: boolean) {
  const rows = await db()
    .update(schema.projects)
    .set({ published })
    .where(and(eq(schema.projects.id, projectId), eq(schema.projects.userId, userId)))
    .returning();
  if (!rows[0]) throw notFound("Project");
  await invalidatePublicPortfolio(userId);
  return rows[0];
}

export async function deleteProject(userId: string, projectId: string) {
  const rows = await db()
    .delete(schema.projects)
    .where(and(eq(schema.projects.id, projectId), eq(schema.projects.userId, userId)))
    .returning({ id: schema.projects.id, repositoryId: schema.projects.repositoryId });
  if (!rows[0]) throw notFound("Project");
  if (rows[0].repositoryId) {
    await db().update(schema.repositories).set({ selected: false }).where(eq(schema.repositories.id, rows[0].repositoryId));
  }
  await invalidatePublicPortfolio(userId);
}

export async function reorderProjects(userId: string, orderedIds: string[]) {
  const owned = await db()
    .select({ id: schema.projects.id })
    .from(schema.projects)
    .where(and(eq(schema.projects.userId, userId), inArray(schema.projects.id, orderedIds)));
  if (owned.length !== orderedIds.length) throw new ApiError(400, "invalid_order", "Unknown project in order list");
  const cases = sql.join(orderedIds.map((id, i) => sql`when ${id}::uuid then ${i}::int`), sql` `);
  await db()
    .update(schema.projects)
    .set({ displayOrder: sql`case ${schema.projects.id} ${cases} end` })
    .where(and(eq(schema.projects.userId, userId), inArray(schema.projects.id, orderedIds)));
  await invalidatePublicPortfolio(userId);
}
