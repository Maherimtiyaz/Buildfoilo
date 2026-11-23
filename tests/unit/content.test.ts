import { describe, expect, it } from "vitest";
import { caseStudyToSections, mergeGeneratedSections, slugify } from "@/features/projects/content";
import { normalizeCaseStudy } from "@/schemas/case-study";
import type { ProjectContent } from "@/schemas";
import { validModelOutput } from "./case-study.test";

const cs = normalizeCaseStudy(validModelOutput);

describe("caseStudyToSections", () => {
  it("creates one section per case-study field with basis and evidence", () => {
    const sections = caseStudyToSections(cs, "ai");
    expect(sections.map((s) => s.kind)).toEqual(["overview", "problem", "solution", "features", "implementation", "architecture", "challenges", "contributions", "highlights", "improvements"]);
    const solution = sections.find((s) => s.kind === "solution")!;
    expect(solution.basis).toBe("verified");
    expect(solution.evidence).toContain("src/app/api/queues/stream/route.ts");
    expect(sections.find((s) => s.kind === "problem")!.body).toBe("");
    expect(sections.find((s) => s.kind === "improvements")!.basis).toBe("inferred");
  });
});

describe("mergeGeneratedSections", () => {
  it("never overwrites user-edited text; offers a suggestion instead", () => {
    const first = caseStudyToSections(cs, "ai");
    const existing: ProjectContent = {
      version: 1,
      dismissedKinds: ["architecture"],
      sections: [
        { ...first[0]!, body: "My own words", userEdited: true },
        ...first.slice(1).filter((s) => s.kind !== "architecture"),
        { id: "c1", kind: "custom", title: "Notes", body: "custom", visible: true, userEdited: true, source: "user", basis: "user", evidence: [], pendingSuggestion: null },
      ],
    };
    const next = caseStudyToSections({ ...cs, overview: "A brand new overview" }, "ai");
    const merged = mergeGeneratedSections(existing, next);

    const overview = merged.sections.find((s) => s.kind === "overview")!;
    expect(overview.body).toBe("My own words");
    expect(overview.pendingSuggestion).toBe("A brand new overview");
    expect(merged.sections.some((s) => s.kind === "architecture")).toBe(false); // user deleted it
    expect(merged.sections.at(-1)!.kind).toBe("custom"); // custom preserved in place
  });

  it("replaces untouched sections", () => {
    const existing: ProjectContent = { version: 1, dismissedKinds: [], sections: caseStudyToSections(cs, "heuristic") };
    const merged = mergeGeneratedSections(existing, caseStudyToSections({ ...cs, overview: "Updated" }, "ai"));
    expect(merged.sections.find((s) => s.kind === "overview")).toMatchObject({ body: "Updated", source: "ai", pendingSuggestion: null });
  });
});

describe("slugify", () => {
  it("produces url-safe slugs", () => {
    expect(slugify("Hello, Wörld! 2.0")).toBe("hello-world-2-0");
    expect(slugify("!!!")).toBe("project");
  });
});
