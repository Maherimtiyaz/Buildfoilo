import { describe, expect, it } from "vitest";
import { categorize, linesFromBody } from "@/features/releases/categorize";

describe("release note categorization", () => {
  it("groups conventional commits and only flags explicit breaking changes", () => {
    const out = categorize(
      [
        { text: "feat: add bulk retry", ref: "commit a1" },
        { text: "fix(api): handle empty queue", ref: "commit b2" },
        { text: "refactor: simplify polling", ref: "commit c3" },
        { text: "feat!: drop Node 16 support", ref: "commit d4" },
        { text: "Merge pull request #12 from x/y", ref: "commit e5" },
        { text: "chore: rename internal helper\n\nBREAKING CHANGE: config key renamed", ref: "commit f6" },
      ],
      null,
    );
    expect(out.features).toEqual(["Add bulk retry"]);
    expect(out.fixes).toEqual(["Handle empty queue"]);
    expect(out.improvements).toEqual(["Simplify polling"]);
    expect(out.breakingChanges.map((b) => b.evidence)).toEqual(["commit d4", "commit f6"]);
    expect(out.summary).toMatch(/1 new feature/);
  });

  it("does not invent breaking changes", () => {
    const out = categorize([{ text: "Remove old endpoint", ref: "commit z" }], null);
    expect(out.breakingChanges).toEqual([]);
  });

  it("extracts bullets from release bodies", () => {
    expect(linesFromBody("Intro\n- one\n* two\n+ three\nnot a bullet")).toEqual(["one", "two", "three"]);
  });
});
