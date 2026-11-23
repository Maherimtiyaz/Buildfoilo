/**
 * Evidence-only case study used when no ANTHROPIC_API_KEY is configured.
 *
 * It never invents anything: every field is either copied from repository
 * metadata/README, derived from verified technology detection, or left null.
 * The UI labels these case studies "Generated without AI".
 */
import type { AnalysisEvidence, CaseStudy, Claim } from "@/schemas/case-study";
import { featureBullets, firstParagraph } from "./readme";

function titleFromName(name: string): string {
  return name
    .replace(/[-_.]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function buildHeuristicCaseStudy(evidence: AnalysisEvidence): CaseStudy {
  const repo = evidence.repository;
  const name = repo.fullName.split("/")[1] ?? repo.fullName;
  const intro = firstParagraph(evidence.readme);
  const bullets = featureBullets(evidence.readme);

  const byCategory = (cat: string) => evidence.detected.filter((t) => t.category === cat).map((t) => t.name);
  const langs = byCategory("language");
  const frameworks = [...byCategory("frontend"), ...byCategory("backend")];
  const data = byCategory("database");
  const ops = [...byCategory("devops"), ...byCategory("cloud")];
  const testing = byCategory("testing");

  const implementation: Claim[] = [];
  if (langs.length) {
    implementation.push({ text: `Written primarily in ${langs.slice(0, 3).join(", ")}.`, basis: "verified", evidence: ["GitHub language statistics"] });
  }
  if (frameworks.length) {
    implementation.push({
      text: `Built with ${frameworks.slice(0, 6).join(", ")}.`,
      basis: "verified",
      evidence: evidence.detected.filter((t) => frameworks.includes(t.name)).slice(0, 6).map((t) => t.evidence),
    });
  }
  if (data.length) {
    implementation.push({
      text: `Data layer uses ${data.join(", ")}.`,
      basis: "verified",
      evidence: evidence.detected.filter((t) => data.includes(t.name)).map((t) => t.evidence),
    });
  }
  if (testing.length) {
    implementation.push({
      text: `Includes automated testing tooling: ${testing.join(", ")}.`,
      basis: "verified",
      evidence: evidence.detected.filter((t) => testing.includes(t.name)).map((t) => t.evidence),
    });
  }
  if (ops.length) {
    implementation.push({
      text: `Deployment and delivery configuration for ${ops.join(", ")}.`,
      basis: "verified",
      evidence: evidence.detected.filter((t) => ops.includes(t.name)).map((t) => t.evidence),
    });
  }

  const highlights: Claim[] = [];
  if (evidence.releases.length) {
    highlights.push({
      text: `${evidence.releases.length} published release${evidence.releases.length === 1 ? "" : "s"}, latest ${evidence.releases[0]!.tag}.`,
      basis: "verified",
      evidence: ["GitHub releases"],
    });
  }
  if (evidence.commitStats.sampled > 0) {
    highlights.push({
      text: `${evidence.commitStats.byOwner} of the ${evidence.commitStats.sampled} most recent commits sampled were authored by the repository owner.`,
      basis: "verified",
      evidence: ["GitHub commit history (sample)"],
    });
  }

  const contribution: Claim | null =
    evidence.commitStats.sampled > 0
      ? {
          text: `Authored ${evidence.commitStats.byOwner} of ${evidence.commitStats.sampled} sampled recent commits${
            evidence.pullRequests.filter((p) => p.byOwner).length
              ? ` and opened ${evidence.pullRequests.filter((p) => p.byOwner).length} of the sampled pull requests`
              : ""
          }.`,
          basis: "verified",
          evidence: ["GitHub commit and pull request history (sample)"],
        }
      : null;

  return {
    projectTitle: titleFromName(name),
    shortDescription: (repo.description ?? intro ?? "").slice(0, 300),
    projectCategory: "",
    overview: intro ?? repo.description ?? "",
    problemStatement: null,
    solution: null,
    keyFeatures: bullets.map((text) => ({ text, basis: "verified" as const, evidence: ["README.md"] })),
    technicalImplementation: implementation,
    architectureSummary: null,
    technologyStack: evidence.detected.map((t) => ({
      name: t.name,
      category: t.category,
      basis: "verified" as const,
      evidence: [t.evidence],
    })),
    engineeringChallenges: [],
    developmentHighlights: highlights,
    contributionSummary: contribution,
    potentialImprovements: [],
    confidence: {
      overall: evidence.readme ? 0.5 : 0.3,
      notes:
        "Generated without AI from repository metadata, README and manifest files only. Problem, solution, architecture and challenges are left empty rather than guessed — add them yourself or configure an Anthropic API key.",
    },
  };
}
