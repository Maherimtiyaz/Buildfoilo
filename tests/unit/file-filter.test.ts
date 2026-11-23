import { describe, expect, it } from "vitest";
import { BUDGET, exclusionReason, selectFiles, summarizeTree } from "@/features/analysis/file-filter";

describe("exclusionReason", () => {
  it.each([
    [".env", "secret"],
    ["config/.env.production", "secret"],
    ["deploy/server.pem", "secret"],
    ["keys/id_rsa", "secret"],
    ["credentials.json", "secret"],
    ["infra/terraform.tfstate", "secret"],
    ["gcp-service-account-prod.json", "secret"],
    [".npmrc", "secret"],
    ["node_modules/react/index.js", "dependency_or_build"],
    ["apps/web/.next/server.js", "dependency_or_build"],
    ["dist/bundle.js", "dependency_or_build"],
    ["vendor/github.com/x/y.go", "dependency_or_build"],
    ["public/logo.png", "binary"],
    ["docs/spec.pdf", "binary"],
    ["package-lock.json", "generated"],
    ["static/app.min.js", "generated"],
  ])("%s → %s", (path, reason) => {
    expect(exclusionReason(path)).toBe(reason);
  });

  it("allows ordinary source and manifests", () => {
    expect(exclusionReason("package.json")).toBeNull();
    expect(exclusionReason("src/server/index.ts")).toBeNull();
    expect(exclusionReason(".env.example".replace(".example", "") + ".example")).toBe("secret"); // .env.* is excluded conservatively
  });

  it("rejects oversized files", () => {
    expect(exclusionReason("src/huge.ts", BUDGET.maxFileSize + 1)).toBe("too_large");
  });
});

describe("selectFiles", () => {
  it("prioritises manifests, caps CI and entry points, and records skipped secrets", () => {
    const entries = [
      { path: "src/index.ts" },
      { path: "package.json" },
      { path: ".env" },
      { path: "Dockerfile" },
      ...Array.from({ length: 6 }, (_, i) => ({ path: `.github/workflows/w${i}.yml` })),
      ...Array.from({ length: 10 }, (_, i) => ({ path: `pkg${i}/main.go` })),
      { path: "node_modules/a/package.json" },
    ];
    const { selected, skipped } = selectFiles(entries);
    expect(selected[0]!.path).toBe("package.json");
    expect(selected.filter((s) => s.category === "ci")).toHaveLength(3);
    expect(selected.filter((s) => s.category === "entry").length).toBeLessThanOrEqual(BUDGET.maxSourceFiles);
    expect(selected.some((s) => s.path.includes("node_modules"))).toBe(false);
    expect(selected.some((s) => s.path === ".env")).toBe(false);
    expect(skipped).toContainEqual({ path: ".env", reason: "secret" });
    expect(selected.length).toBeLessThanOrEqual(BUDGET.maxFiles);
  });

  it("summarizeTree hides dependencies and secrets", () => {
    const tree = summarizeTree([{ path: "src/a/b/c.ts" }, { path: "node_modules/x/y.js" }, { path: ".env" }]);
    expect(tree).toEqual(["src/a/b"]);
  });
});
