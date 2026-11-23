import { describe, expect, it } from "vitest";
import { detectTechnologies, parseCargo, parseGoMod, parsePyproject, parseRequirements } from "@/features/analysis/detect";

const names = (list: { name: string }[]) => list.map((t) => t.name);

describe("detectTechnologies", () => {
  it("detects JS frameworks, tools and testing from package.json with evidence", () => {
    const pkg = JSON.stringify({ dependencies: { next: "15", react: "19", "@prisma/client": "5", "@aws-sdk/client-s3": "3" }, devDependencies: { vitest: "2", typescript: "5" } });
    const techs = detectTechnologies([{ path: "package.json", content: pkg }], {});
    expect(names(techs)).toEqual(expect.arrayContaining(["Next.js", "React", "Prisma", "AWS", "Vitest", "TypeScript"]));
    expect(techs.find((t) => t.name === "Next.js")).toMatchObject({ category: "frontend", evidence: "package.json → dependencies.next" });
  });

  it("detects Python, Go and Rust ecosystems", () => {
    const techs = detectTechnologies(
      [
        { path: "requirements.txt", content: "fastapi==0.1\nSQLAlchemy>=2 # orm\n-r dev.txt\n" },
        { path: "go.mod", content: "module x\nrequire (\n\tgithub.com/gin-gonic/gin v1.9.0\n\tgorm.io/gorm v1.25.0\n)\n" },
        { path: "Cargo.toml", content: "[dependencies]\ntokio = \"1\"\naxum = { version = \"0.7\" }\n" },
      ],
      {},
    );
    expect(names(techs)).toEqual(expect.arrayContaining(["FastAPI", "SQLAlchemy", "Gin", "GORM", "Tokio", "Axum"]));
  });

  it("detects infrastructure from config files and prisma datasources", () => {
    const techs = detectTechnologies(
      [
        { path: "Dockerfile", content: "FROM node" },
        { path: ".github/workflows/ci.yml", content: "on: push" },
        { path: "prisma/schema.prisma", content: 'datasource db {\n provider = "postgresql"\n}' },
        { path: "k8s/deploy.yaml", content: "apiVersion: apps/v1\nkind: Deployment\n" },
      ],
      {},
    );
    expect(names(techs)).toEqual(expect.arrayContaining(["Docker", "GitHub Actions", "Prisma", "PostgreSQL", "Kubernetes"]));
  });

  it("lists significant programming languages and ignores markup", () => {
    const techs = detectTechnologies([], { TypeScript: 9000, HTML: 5000, Shell: 50 });
    expect(names(techs)).toEqual(["TypeScript"]);
  });

  it("tolerates malformed manifests", () => {
    expect(() => detectTechnologies([{ path: "package.json", content: "{not json" }], {})).not.toThrow();
  });
});

describe("manifest parsers", () => {
  it("parses requirements, pyproject, go.mod and Cargo", () => {
    expect(parseRequirements("Django>=4\n# c\nflask[async]==2\n")).toEqual(["django", "flask"]);
    expect(parsePyproject('[project]\ndependencies = ["fastapi>=0.1", "pydantic[email]"]\n')).toEqual(["fastapi", "pydantic"]);
    expect(parsePyproject("[tool.poetry.dependencies]\npython = \"^3.12\"\ndjango = \"^5\"\n")).toEqual(["django"]);
    expect(parseGoMod("require github.com/spf13/cobra v1.8.0")).toEqual(["github.com/spf13/cobra"]);
    expect(parseCargo("[dependencies]\nserde = \"1\"\n[dev-dependencies]\ninsta = \"1\"\n")).toEqual(["serde", "insta"]);
  });
});
