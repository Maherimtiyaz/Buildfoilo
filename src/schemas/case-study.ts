/**
 * The contract between the analysis engine and the rest of the app.
 *
 * `caseStudyModelSchema` is what Claude must return (sent as a structured
 * output schema, so it avoids constraints the JSON-schema subset rejects).
 * `caseStudySchema` re-validates and normalises the result with limits before
 * anything is stored or rendered.
 */
import { z } from "zod";

export const TECH_CATEGORIES = [
  "language",
  "frontend",
  "backend",
  "database",
  "cloud",
  "devops",
  "testing",
  "tools",
] as const;

export const TECH_CATEGORY_LABELS: Record<(typeof TECH_CATEGORIES)[number], string> = {
  language: "Programming Languages",
  frontend: "Frontend",
  backend: "Backend",
  database: "Databases",
  cloud: "Cloud & Infrastructure",
  devops: "DevOps",
  testing: "Testing",
  tools: "Tools & Platforms",
};

/* The model-facing schema: no min/max, everything required, nullable where absent. */
const modelClaim = z.object({
  text: z.string(),
  basis: z.enum(["verified", "inferred"]),
  evidence: z.array(z.string()),
});

export const caseStudyModelSchema = z.object({
  projectTitle: z.string(),
  shortDescription: z.string(),
  projectCategory: z.string(),
  overview: z.string(),
  problemStatement: modelClaim.nullable(),
  solution: modelClaim.nullable(),
  keyFeatures: z.array(modelClaim),
  technicalImplementation: z.array(modelClaim),
  architectureSummary: modelClaim.nullable(),
  technologyStack: z.array(
    z.object({
      name: z.string(),
      category: z.enum(TECH_CATEGORIES),
      basis: z.enum(["verified", "inferred"]),
      evidence: z.array(z.string()),
    }),
  ),
  engineeringChallenges: z.array(modelClaim),
  developmentHighlights: z.array(modelClaim),
  contributionSummary: modelClaim.nullable(),
  potentialImprovements: z.array(z.string()),
  confidence: z.object({
    overall: z.number(),
    notes: z.string(),
  }),
});
export type CaseStudyModelOutput = z.infer<typeof caseStudyModelSchema>;

/* The stored schema: same shape, with limits and normalisation. */
const str = (max: number) => z.string().trim().max(max);
export const claimSchema = z.object({
  text: str(2000).min(1),
  basis: z.enum(["verified", "inferred"]),
  evidence: z.array(str(300)).max(12),
});
export type Claim = z.infer<typeof claimSchema>;

export const technologyClaimSchema = z.object({
  name: str(60).min(1),
  category: z.enum(TECH_CATEGORIES),
  basis: z.enum(["verified", "inferred"]),
  evidence: z.array(str(300)).max(12),
});

export const caseStudySchema = z.object({
  projectTitle: str(120).min(1),
  shortDescription: str(300),
  projectCategory: str(80),
  overview: str(4000),
  problemStatement: claimSchema.nullable(),
  solution: claimSchema.nullable(),
  keyFeatures: z.array(claimSchema).max(15),
  technicalImplementation: z.array(claimSchema).max(15),
  architectureSummary: claimSchema.nullable(),
  technologyStack: z.array(technologyClaimSchema).max(60),
  engineeringChallenges: z.array(claimSchema).max(10),
  developmentHighlights: z.array(claimSchema).max(10),
  contributionSummary: claimSchema.nullable(),
  potentialImprovements: z.array(str(500)).max(10),
  confidence: z.object({
    overall: z.number().min(0).max(1),
    notes: str(1000),
  }),
});
export type CaseStudy = z.infer<typeof caseStudySchema>;

/** Clamp model output into the stored schema instead of rejecting near-misses. */
export function normalizeCaseStudy(raw: CaseStudyModelOutput): CaseStudy {
  const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
  const claim = (c: z.infer<typeof modelClaim> | null) =>
    c && c.text.trim()
      ? { text: clip(c.text.trim(), 2000), basis: c.basis, evidence: c.evidence.slice(0, 12).map((e) => clip(e, 300)) }
      : null;
  const claims = (list: z.infer<typeof modelClaim>[], max: number) =>
    list.map(claim).filter((c): c is Claim => c !== null).slice(0, max);

  return caseStudySchema.parse({
    projectTitle: clip(raw.projectTitle.trim() || "Untitled project", 120),
    shortDescription: clip(raw.shortDescription.trim(), 300),
    projectCategory: clip(raw.projectCategory.trim(), 80),
    overview: clip(raw.overview.trim(), 4000),
    problemStatement: claim(raw.problemStatement),
    solution: claim(raw.solution),
    keyFeatures: claims(raw.keyFeatures, 15),
    technicalImplementation: claims(raw.technicalImplementation, 15),
    architectureSummary: claim(raw.architectureSummary),
    technologyStack: raw.technologyStack
      .filter((t) => t.name.trim())
      .slice(0, 60)
      .map((t) => ({
        name: clip(t.name.trim(), 60),
        category: t.category,
        basis: t.basis,
        evidence: t.evidence.slice(0, 12).map((e) => clip(e, 300)),
      })),
    engineeringChallenges: claims(raw.engineeringChallenges, 10),
    developmentHighlights: claims(raw.developmentHighlights, 10),
    contributionSummary: claim(raw.contributionSummary),
    potentialImprovements: raw.potentialImprovements.map((s) => clip(s.trim(), 500)).filter(Boolean).slice(0, 10),
    confidence: {
      overall: Math.min(1, Math.max(0, Number.isFinite(raw.confidence.overall) ? raw.confidence.overall : 0)),
      notes: clip(raw.confidence.notes.trim(), 1000),
    },
  });
}

/* ------------------------------------------------- evidence bundle (stored) */

export const detectedTechSchema = z.object({
  name: z.string(),
  category: z.enum(TECH_CATEGORIES),
  evidence: z.string(),
});
export type DetectedTech = z.infer<typeof detectedTechSchema>;

export const analysisEvidenceSchema = z.object({
  collectedAt: z.string(),
  repository: z.object({
    fullName: z.string(),
    description: z.string().nullable(),
    homepageUrl: z.string().nullable(),
    primaryLanguage: z.string().nullable(),
    languages: z.record(z.string(), z.number()),
    topics: z.array(z.string()),
    stars: z.number(),
    forks: z.number(),
    license: z.string().nullable(),
    createdAt: z.string().nullable(),
    pushedAt: z.string().nullable(),
    isFork: z.boolean(),
  }),
  ownerLogin: z.string().nullable(),
  readme: z.string().nullable(),
  tree: z.array(z.string()),
  files: z.array(
    z.object({ path: z.string(), reason: z.string(), content: z.string(), truncated: z.boolean() }),
  ),
  skipped: z.array(z.object({ path: z.string(), reason: z.string() })),
  detected: z.array(detectedTechSchema),
  commits: z.array(
    z.object({ sha: z.string(), message: z.string(), date: z.string().nullable(), authoredByOwner: z.boolean() }),
  ),
  commitStats: z.object({ sampled: z.number(), byOwner: z.number() }),
  pullRequests: z.array(
    z.object({ number: z.number(), title: z.string(), state: z.string(), mergedAt: z.string().nullable(), byOwner: z.boolean() }),
  ),
  releases: z.array(z.object({ tag: z.string(), name: z.string().nullable(), publishedAt: z.string().nullable() })),
  totalChars: z.number(),
});
export type AnalysisEvidence = z.infer<typeof analysisEvidenceSchema>;
