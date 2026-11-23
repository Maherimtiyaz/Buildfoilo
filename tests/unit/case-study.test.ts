import { describe, expect, it } from "vitest";
import { caseStudyModelSchema, caseStudySchema, normalizeCaseStudy, type CaseStudyModelOutput } from "@/schemas/case-study";

export const validModelOutput: CaseStudyModelOutput = {
  projectTitle: "Queue Dashboard",
  shortDescription: "Realtime dashboard for job queues.",
  projectCategory: "Developer tool",
  overview: "A dashboard.",
  problemStatement: null,
  solution: { text: "Streams counts over SSE.", basis: "verified", evidence: ["src/app/api/queues/stream/route.ts"] },
  keyFeatures: [{ text: "Bulk retry", basis: "verified", evidence: ["README.md"] }, { text: "   ", basis: "inferred", evidence: [] }],
  technicalImplementation: [],
  architectureSummary: null,
  technologyStack: [{ name: "Next.js", category: "frontend", basis: "verified", evidence: ["package.json → dependencies.next"] }],
  engineeringChallenges: [],
  developmentHighlights: [],
  contributionSummary: null,
  potentialImprovements: ["Add load tests"],
  confidence: { overall: 1.7, notes: "Good evidence." },
};

describe("AI output validation", () => {
  it("accepts a well-formed model response", () => {
    expect(caseStudyModelSchema.safeParse(validModelOutput).success).toBe(true);
  });

  it("rejects missing properties and invalid enums", () => {
    const { projectTitle: _t, ...missing } = validModelOutput;
    expect(caseStudyModelSchema.safeParse(missing).success).toBe(false);
    expect(caseStudyModelSchema.safeParse({ ...validModelOutput, technologyStack: [{ name: "X", category: "magic", basis: "verified", evidence: [] }] }).success).toBe(false);
    expect(caseStudyModelSchema.safeParse({ ...validModelOutput, solution: { text: "x", basis: "certain", evidence: [] } }).success).toBe(false);
  });

  it("normalizes: clamps confidence, drops blank claims, clips long text", () => {
    const out = normalizeCaseStudy({ ...validModelOutput, overview: "x".repeat(10_000) });
    expect(out.confidence.overall).toBe(1);
    expect(out.keyFeatures).toHaveLength(1);
    expect(out.overview.length).toBeLessThanOrEqual(4000);
    expect(caseStudySchema.safeParse(out).success).toBe(true);
  });

  it("keeps unsupported fields empty rather than inventing them", () => {
    const out = normalizeCaseStudy(validModelOutput);
    expect(out.problemStatement).toBeNull();
    expect(out.contributionSummary).toBeNull();
  });
});
