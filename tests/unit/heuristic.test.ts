import { describe, expect, it } from "vitest";
import { buildHeuristicCaseStudy } from "@/features/analysis/heuristic";
import { caseStudySchema, type AnalysisEvidence } from "@/schemas/case-study";
import { featureBullets, firstParagraph } from "@/features/analysis/readme";

const evidence: AnalysisEvidence = {
  collectedAt: new Date().toISOString(),
  repository: { fullName: "me/my-cool_app", description: "A thing", homepageUrl: null, primaryLanguage: "Go", languages: { Go: 100 }, topics: [], stars: 0, forks: 0, license: null, createdAt: null, pushedAt: null, isFork: false },
  ownerLogin: "me",
  readme: "# My app\n\n[![ci](x)](y)\n\nIt does **useful** things.\n\n## Features\n\n- Fast\n- Small\n\n## Install\n- npm i",
  tree: [],
  files: [],
  skipped: [],
  detected: [{ name: "Go", category: "language", evidence: "GitHub language statistics" }],
  commits: [],
  commitStats: { sampled: 0, byOwner: 0 },
  pullRequests: [],
  releases: [],
  totalChars: 0,
};

describe("heuristic case study (no AI)", () => {
  it("uses only evidence and leaves unsupported sections empty", () => {
    const cs = buildHeuristicCaseStudy(evidence);
    expect(caseStudySchema.safeParse(cs).success).toBe(true);
    expect(cs.projectTitle).toBe("My Cool App");
    expect(cs.overview).toBe("It does useful things.");
    expect(cs.keyFeatures.map((f) => f.text)).toEqual(["Fast", "Small"]);
    expect(cs.problemStatement).toBeNull();
    expect(cs.architectureSummary).toBeNull();
    expect(cs.engineeringChallenges).toEqual([]);
    expect(cs.contributionSummary).toBeNull(); // no commit evidence → no contribution claim
    expect(cs.technologyStack.every((t) => t.basis === "verified")).toBe(true);
  });

  it("README helpers handle missing READMEs", () => {
    expect(firstParagraph(null)).toBeNull();
    expect(featureBullets(undefined)).toEqual([]);
  });
});
