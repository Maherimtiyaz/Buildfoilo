/**
 * Deterministic technology detection from manifests, config files and GitHub
 * language statistics. Everything returned here is a *verified* fact with a
 * pointer to the file that proves it — it is what the AI step is grounded on,
 * and what we fall back to when no AI key is configured.
 *
 * Note: detection says a technology is *used in a repository*. It says nothing
 * about the developer's proficiency.
 */
import type { DetectedTech } from "@/schemas/case-study";
import {
  GO_CATALOG,
  JVM_CATALOG,
  NON_PROGRAMMING_LANGUAGES,
  NPM_CATALOG,
  PHP_CATALOG,
  PYTHON_CATALOG,
  RUBY_CATALOG,
  RUST_CATALOG,
  lookup,
  type CatalogEntry,
} from "./tech-catalog";

export type FileContent = { path: string; content: string };

class Collector {
  private map = new Map<string, DetectedTech>();
  add(entry: CatalogEntry | null, evidence: string) {
    if (!entry) return;
    const key = entry.name.toLowerCase();
    if (!this.map.has(key)) this.map.set(key, { name: entry.name, category: entry.category, evidence });
  }
  list(): DetectedTech[] {
    return [...this.map.values()];
  }
}

const base = (p: string) => p.split("/").pop() ?? p;

export function parsePackageJson(content: string): Record<string, string[]> {
  try {
    const json = JSON.parse(content) as Record<string, unknown>;
    const out: Record<string, string[]> = {};
    for (const field of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
      const deps = json[field];
      if (deps && typeof deps === "object") out[field] = Object.keys(deps as Record<string, unknown>);
    }
    return out;
  } catch {
    return {};
  }
}

export function parseRequirements(content: string): string[] {
  return content
    .split("\n")
    .map((l) => l.replace(/#.*/, "").trim())
    .filter((l) => l && !l.startsWith("-"))
    .map((l) => l.split(/[<>=!~;\[\s]/)[0]!.toLowerCase())
    .filter(Boolean);
}

export function parsePyproject(content: string): string[] {
  const deps = new Set<string>();
  // PEP 621 `dependencies = [ "x>=1", ... ]` arrays (including optional groups)
  for (const m of content.matchAll(/^\s*[\w-]*dependencies\s*=\s*\[([\s\S]*?)\]/gm)) {
    for (const d of m[1]!.matchAll(/["']([A-Za-z0-9_.\-\[\]]+)/g)) deps.add(d[1]!.split("[")[0]!.toLowerCase());
  }
  // Poetry `[tool.poetry.dependencies]` tables
  for (const m of content.matchAll(/\[tool\.poetry\.(?:dev-|group\.\w+\.)?dependencies\]([\s\S]*?)(?=\n\[|$)/g)) {
    for (const line of m[1]!.split("\n")) {
      const name = line.match(/^\s*([A-Za-z0-9_.-]+)\s*=/)?.[1];
      if (name && name !== "python") deps.add(name.toLowerCase());
    }
  }
  return [...deps];
}

export function parseGoMod(content: string): string[] {
  const mods: string[] = [];
  for (const line of content.split("\n")) {
    const m = line.trim().match(/^(?:require\s+)?([a-z0-9.\-]+\.[a-z]{2,}\/[^\s]+)\s+v/i);
    if (m) mods.push(m[1]!);
  }
  return mods;
}

export function parseCargo(content: string): string[] {
  const deps: string[] = [];
  for (const m of content.matchAll(/\[(?:dev-|build-)?dependencies\]([\s\S]*?)(?=\n\[|$)/g)) {
    for (const line of m[1]!.split("\n")) {
      const name = line.match(/^\s*([A-Za-z0-9_-]+)\s*=/)?.[1];
      if (name) deps.push(name);
    }
  }
  return deps;
}

export function parseGemfile(content: string): string[] {
  return [...content.matchAll(/^\s*gem\s+["']([^"']+)["']/gm)].map((m) => m[1]!);
}

export function detectTechnologies(files: FileContent[], languages: Record<string, number>): DetectedTech[] {
  const c = new Collector();

  // 1. Languages from GitHub's linguist stats (ordered by bytes).
  const total = Object.values(languages).reduce((a, b) => a + b, 0) || 1;
  for (const [lang, bytes] of Object.entries(languages).sort((a, b) => b[1] - a[1])) {
    if (NON_PROGRAMMING_LANGUAGES.has(lang) || bytes / total < 0.01) continue;
    c.add({ name: lang, category: "language" }, `GitHub language statistics (${((bytes / total) * 100).toFixed(1)}%)`);
  }

  for (const f of files) {
    const name = base(f.path);
    const text = f.content;

    if (name === "package.json") {
      const deps = parsePackageJson(text);
      for (const [field, list] of Object.entries(deps)) {
        for (const dep of list) c.add(lookup(NPM_CATALOG, dep), `${f.path} → ${field}.${dep}`);
      }
    } else if (name === "requirements.txt" || name === "Pipfile") {
      for (const dep of parseRequirements(text)) c.add(lookup(PYTHON_CATALOG, dep), `${f.path} → ${dep}`);
    } else if (name === "pyproject.toml" || name === "setup.py" || name === "setup.cfg") {
      const deps = name === "pyproject.toml" ? parsePyproject(text) : [...text.matchAll(/["']([A-Za-z0-9_.-]+)\s*(?:[<>=~!]|["'])/g)].map((m) => m[1]!.toLowerCase());
      for (const dep of deps) c.add(lookup(PYTHON_CATALOG, dep), `${f.path} → ${dep}`);
    } else if (name === "go.mod") {
      for (const mod of parseGoMod(text)) c.add(lookup(GO_CATALOG, mod), `${f.path} → ${mod}`);
    } else if (name === "Cargo.toml") {
      for (const dep of parseCargo(text)) c.add(lookup(RUST_CATALOG, dep), `${f.path} → ${dep}`);
    } else if (name === "Gemfile") {
      for (const dep of parseGemfile(text)) c.add(lookup(RUBY_CATALOG, dep), `${f.path} → ${dep}`);
    } else if (name === "composer.json") {
      try {
        const json = JSON.parse(text) as { require?: Record<string, string>; "require-dev"?: Record<string, string> };
        for (const dep of [...Object.keys(json.require ?? {}), ...Object.keys(json["require-dev"] ?? {})]) {
          c.add(lookup(PHP_CATALOG, dep), `${f.path} → ${dep}`);
        }
      } catch {
        /* malformed manifest: ignore */
      }
    } else if (name === "pom.xml" || name.startsWith("build.gradle")) {
      for (const [key, entry] of Object.entries(JVM_CATALOG)) {
        if (text.toLowerCase().includes(key)) c.add(entry, `${f.path} mentions ${key}`);
      }
    } else if (name === "schema.prisma") {
      c.add({ name: "Prisma", category: "database" }, f.path);
      const provider = text.match(/provider\s*=\s*"(postgresql|mysql|sqlite|mongodb|sqlserver|cockroachdb)"/)?.[1];
      const dbNames: Record<string, string> = {
        postgresql: "PostgreSQL", mysql: "MySQL", sqlite: "SQLite", mongodb: "MongoDB", sqlserver: "SQL Server", cockroachdb: "CockroachDB",
      };
      if (provider) c.add({ name: dbNames[provider]!, category: "database" }, `${f.path} → datasource provider "${provider}"`);
    }

    // Config / infrastructure files prove the tool by their presence.
    if (name === "Dockerfile") c.add({ name: "Docker", category: "devops" }, f.path);
    if (/^(docker-)?compose\.ya?ml$/.test(name)) {
      c.add({ name: "Docker Compose", category: "devops" }, f.path);
      if (/image:\s*postgres/i.test(text)) c.add({ name: "PostgreSQL", category: "database" }, `${f.path} → postgres service`);
      if (/image:\s*redis/i.test(text)) c.add({ name: "Redis", category: "database" }, `${f.path} → redis service`);
      if (/image:\s*mongo/i.test(text)) c.add({ name: "MongoDB", category: "database" }, `${f.path} → mongo service`);
    }
    if (/^\.github\/workflows\//.test(f.path)) c.add({ name: "GitHub Actions", category: "devops" }, f.path);
    if (name === ".gitlab-ci.yml") c.add({ name: "GitLab CI", category: "devops" }, f.path);
    if (name === "Jenkinsfile") c.add({ name: "Jenkins", category: "devops" }, f.path);
    if (name === "vercel.json") c.add({ name: "Vercel", category: "cloud" }, f.path);
    if (name === "netlify.toml") c.add({ name: "Netlify", category: "cloud" }, f.path);
    if (name === "fly.toml") c.add({ name: "Fly.io", category: "cloud" }, f.path);
    if (name === "render.yaml") c.add({ name: "Render", category: "cloud" }, f.path);
    if (name === "railway.json") c.add({ name: "Railway", category: "cloud" }, f.path);
    if (name === "Procfile") c.add({ name: "Heroku", category: "cloud" }, f.path);
    if (name === "wrangler.toml") c.add({ name: "Cloudflare Workers", category: "cloud" }, f.path);
    if (name === "firebase.json") c.add({ name: "Firebase", category: "cloud" }, f.path);
    if (f.path === "supabase/config.toml") c.add({ name: "Supabase", category: "cloud" }, f.path);
    if (/^serverless\.ya?ml$/.test(name)) c.add({ name: "Serverless Framework", category: "devops" }, f.path);
    if (name === "cdk.json") c.add({ name: "AWS CDK", category: "devops" }, f.path);
    if (/\.tf$/.test(name)) c.add({ name: "Terraform", category: "devops" }, f.path);
    if (/\.ya?ml$/.test(name) && /^kind:\s*(Deployment|StatefulSet|Service|Ingress)\b/m.test(text)) {
      c.add({ name: "Kubernetes", category: "devops" }, f.path);
    }
    if (name === "Chart.yaml") c.add({ name: "Helm", category: "devops" }, f.path);
    if (name === "turbo.json") c.add({ name: "Turborepo", category: "devops" }, f.path);
    if (name === "nx.json") c.add({ name: "Nx", category: "devops" }, f.path);
    if (name === "tsconfig.json") c.add({ name: "TypeScript", category: "language" }, f.path);
    if (/^playwright\.config\./.test(name)) c.add({ name: "Playwright", category: "testing" }, f.path);
    if (/^vitest\.config\./.test(name)) c.add({ name: "Vitest", category: "testing" }, f.path);
    if (/^jest\.config\./.test(name)) c.add({ name: "Jest", category: "testing" }, f.path);
    if (/^cypress\.config\./.test(name)) c.add({ name: "Cypress", category: "testing" }, f.path);
    if (name === "pytest.ini") c.add({ name: "pytest", category: "testing" }, f.path);
    if (/^tailwind\.config\./.test(name)) c.add({ name: "Tailwind CSS", category: "frontend" }, f.path);
    if (/^drizzle\.config\./.test(name)) c.add({ name: "Drizzle ORM", category: "database" }, f.path);
  }

  return c.list();
}
