/**
 * Converts AI/heuristic case studies into editable project sections, and
 * merges regenerated content without clobbering user edits.
 */
import type { CaseStudy, Claim } from "@/schemas/case-study";
import {
  SECTION_TITLES,
  type ProjectContent,
  type ProjectSection,
  type SectionKind,
} from "@/schemas";

export const GENERATED_ORDER: SectionKind[] = [
  "overview",
  "problem",
  "solution",
  "features",
  "implementation",
  "architecture",
  "challenges",
  "contributions",
  "highlights",
  "improvements",
];

function basisOf(claims: Claim[]): ProjectSection["basis"] {
  if (!claims.length) return "verified";
  const kinds = new Set(claims.map((c) => c.basis));
  return kinds.size > 1 ? "mixed" : (claims[0]!.basis as "verified" | "inferred");
}

function evidenceOf(claims: Claim[]): string[] {
  return [...new Set(claims.flatMap((c) => c.evidence))].slice(0, 30);
}

const bullets = (claims: Claim[]) => claims.map((c) => `- ${c.text.replace(/\n+/g, " ")}`).join("\n");

let counter = 0;
export function sectionId(kind: string): string {
  counter = (counter + 1) % 1_000_000;
  return `${kind}-${Date.now().toString(36)}-${counter.toString(36)}`;
}

export function caseStudyToSections(cs: CaseStudy, source: "ai" | "heuristic"): ProjectSection[] {
  const make = (kind: SectionKind, claims: Claim[], body: string): ProjectSection => ({
    id: sectionId(kind),
    kind,
    title: SECTION_TITLES[kind],
    body,
    visible: true,
    userEdited: false,
    source,
    basis: basisOf(claims),
    evidence: evidenceOf(claims),
    pendingSuggestion: null,
  });
  const single = (c: Claim | null) => (c ? [c] : []);

  return [
    make("overview", [], cs.overview),
    make("problem", single(cs.problemStatement), cs.problemStatement?.text ?? ""),
    make("solution", single(cs.solution), cs.solution?.text ?? ""),
    make("features", cs.keyFeatures, bullets(cs.keyFeatures)),
    make("implementation", cs.technicalImplementation, bullets(cs.technicalImplementation)),
    make("architecture", single(cs.architectureSummary), cs.architectureSummary?.text ?? ""),
    make("challenges", cs.engineeringChallenges, bullets(cs.engineeringChallenges)),
    make("contributions", single(cs.contributionSummary), cs.contributionSummary?.text ?? ""),
    make("highlights", cs.developmentHighlights, bullets(cs.developmentHighlights)),
    {
      ...make("improvements", [], cs.potentialImprovements.map((s) => `- ${s}`).join("\n")),
      basis: "inferred",
    },
  ];
}

/**
 * Merge freshly generated sections into existing content.
 * - Sections the user never edited are replaced.
 * - User-edited sections keep their text; the new text is offered as a
 *   `pendingSuggestion` the user can accept or dismiss.
 * - Sections the user deleted (dismissedKinds) are not re-added.
 * - Custom sections and ordering are preserved.
 */
export function mergeGeneratedSections(existing: ProjectContent | null, incoming: ProjectSection[]): ProjectContent {
  if (!existing || existing.sections.length === 0) {
    return { version: 1, sections: incoming, dismissedKinds: existing?.dismissedKinds ?? [] };
  }
  const dismissed = new Set(existing.dismissedKinds);
  const byKind = new Map(incoming.map((s) => [s.kind, s]));
  const seen = new Set<SectionKind>();

  const sections = existing.sections.map((section) => {
    if (section.kind === "custom" || seen.has(section.kind)) return section;
    seen.add(section.kind);
    const next = byKind.get(section.kind);
    if (!next) return section;
    if (section.userEdited && section.body.trim()) {
      return next.body.trim() && next.body !== section.body ? { ...section, pendingSuggestion: next.body } : section;
    }
    return { ...section, body: next.body, source: next.source, basis: next.basis, evidence: next.evidence, pendingSuggestion: null };
  });

  for (const s of incoming) {
    if (!seen.has(s.kind) && !dismissed.has(s.kind)) {
      // Insert after the last section that precedes it in the canonical order.
      const order = GENERATED_ORDER.indexOf(s.kind);
      let insertAt = sections.length;
      for (let i = sections.length - 1; i >= 0; i--) {
        const idx = GENERATED_ORDER.indexOf(sections[i]!.kind);
        if (idx !== -1 && idx < order) {
          insertAt = i + 1;
          break;
        }
        if (i === 0) insertAt = 0;
      }
      sections.splice(insertAt, 0, s);
    }
  }
  return { version: 1, sections, dismissedKinds: existing.dismissedKinds };
}

export function slugify(input: string): string {
  const slug = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug || "project";
}
