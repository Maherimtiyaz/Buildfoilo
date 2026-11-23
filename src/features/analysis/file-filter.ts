/**
 * Decides which repository files may be read and sent to the model.
 *
 * We never send whole repositories: only manifests, technology config, CI and a
 * handful of entry-point excerpts, under hard per-file and total budgets.
 * Secrets, credentials, dependencies, build output, binaries and generated
 * files are always excluded.
 */

export const BUDGET = {
  maxFiles: 24,
  maxSourceFiles: 6,
  maxBytesPerFile: 12_000,
  maxTotalChars: 90_000,
  maxReadmeChars: 15_000,
  maxFileSize: 200_000,
  maxTreeEntries: 400,
};

const EXCLUDED_DIRS = [
  "node_modules", "vendor", "dist", "build", "out", ".next", ".nuxt", ".svelte-kit", ".output",
  "coverage", "target", "__pycache__", ".git", ".venv", "venv", "env", ".idea", ".vscode",
  "bower_components", ".gradle", "Pods", "DerivedData", ".terraform", ".turbo", ".cache",
  "public/build", "storybook-static", ".expo",
];

const SECRET_PATTERNS: RegExp[] = [
  /(^|\/)\.env(\..*)?$/i,
  /(^|\/)\.envrc$/i,
  /\.(pem|key|p12|pfx|jks|keystore|crt|cer|der|asc|gpg|ppk|ovpn)$/i,
  /(^|\/)id_(rsa|dsa|ecdsa|ed25519)(\.pub)?$/i,
  /(^|\/)(credentials|secrets?)(\.[a-z]+)?$/i,
  /(^|\/)\.(npmrc|pypirc|netrc|htpasswd|git-credentials|dockercfg)$/i,
  /service[-_]?account[^/]*\.json$/i,
  /(^|\/)[^/]*(credential|secret|private[-_]?key)s?[^/]*\.(json|ya?ml|toml|ini|txt|cfg|conf|xml|p8)$/i,
  /(^|\/)firebase[-_]?adminsdk.*\.json$/i,
  /\.tfstate(\.backup)?$/i,
  /\.tfvars$/i,
];

const BINARY_EXT =
  /\.(png|jpe?g|gif|webp|avif|ico|bmp|tiff?|psd|svg|mp[34]|mov|avi|webm|wav|flac|ogg|pdf|zip|gz|tgz|bz2|xz|7z|rar|jar|war|exe|dll|so|dylib|bin|o|a|class|pyc|wasm|woff2?|ttf|otf|eot|db|sqlite3?|parquet|pkl|h5|onnx|pt|ckpt|npy|dmg|iso|apk|ipa)$/i;

const GENERATED =
  /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|composer\.lock|Gemfile\.lock|Cargo\.lock|poetry\.lock|Pipfile\.lock|go\.sum|uv\.lock)$|\.min\.(js|css)$|\.map$|\.snap$|\.generated\.|(^|\/)generated\//i;

export type SkipReason = "secret" | "dependency_or_build" | "binary" | "generated" | "too_large";

export function exclusionReason(path: string, size?: number): SkipReason | null {
  const p = path.replace(/^\.\//, "");
  if (SECRET_PATTERNS.some((re) => re.test(p))) return "secret";
  const segments = p.split("/");
  if (segments.some((s, i) => EXCLUDED_DIRS.includes(s) || EXCLUDED_DIRS.includes(segments.slice(0, i + 1).join("/")))) {
    return "dependency_or_build";
  }
  if (BINARY_EXT.test(p)) return "binary";
  if (GENERATED.test(p)) return "generated";
  if (size !== undefined && size > BUDGET.maxFileSize) return "too_large";
  return null;
}

/* What each interesting file tells us, in priority order. */
const MANIFESTS = [
  "package.json", "requirements.txt", "pyproject.toml", "Pipfile", "setup.py", "setup.cfg",
  "go.mod", "Cargo.toml", "Gemfile", "composer.json", "pom.xml", "build.gradle", "build.gradle.kts",
  "mix.exs", "pubspec.yaml", "Package.swift", "deno.json", "environment.yml",
];
const CONFIGS = [
  "Dockerfile", "docker-compose.yml", "docker-compose.yaml", "compose.yml", "compose.yaml",
  "vercel.json", "netlify.toml", "fly.toml", "render.yaml", "railway.json", "Procfile", "app.json",
  "serverless.yml", "serverless.yaml", "schema.prisma", "drizzle.config.ts", "tsconfig.json",
  "next.config.js", "next.config.mjs", "next.config.ts", "vite.config.ts", "vite.config.js",
  "nuxt.config.ts", "svelte.config.js", "astro.config.mjs", "angular.json", "tailwind.config.js",
  "tailwind.config.ts", "jest.config.js", "jest.config.ts", "vitest.config.ts", "playwright.config.ts",
  "cypress.config.ts", "pytest.ini", "tox.ini", "Makefile", "turbo.json", "nx.json", "lerna.json",
  "pnpm-workspace.yaml", "supabase/config.toml", "firebase.json", "wrangler.toml", "cdk.json",
  "skaffold.yaml", "Chart.yaml", ".gitlab-ci.yml", "Jenkinsfile", "azure-pipelines.yml", "bitbucket-pipelines.yml",
];
const ENTRY_BASENAMES =
  /^(main|index|app|server|cli|lib|mod|api|routes?|handler|worker|manage|wsgi|asgi)\.(ts|tsx|js|jsx|mjs|py|go|rs|rb|java|kt|php|ex|swift|dart|cs)$/i;
const SOURCE_EXT = /\.(ts|tsx|js|jsx|mjs|py|go|rs|rb|java|kt|php|ex|exs|swift|dart|cs|c|cc|cpp|h|hpp|scala|vue|svelte)$/i;

export type FileCategory = "manifest" | "config" | "ci" | "infra" | "entry" | "source";

export function categorize(path: string): FileCategory | null {
  const base = path.split("/").pop() ?? path;
  const depth = path.split("/").length - 1;
  if (MANIFESTS.includes(base) && depth <= 2) return "manifest";
  if (/^\.github\/workflows\/[^/]+\.ya?ml$/i.test(path)) return "ci";
  if ((CONFIGS.includes(base) || CONFIGS.includes(path)) && depth <= 2) return "config";
  if (/\.tf$/i.test(path) && depth <= 2) return "infra";
  if (/(^|\/)(k8s|kubernetes|helm|deploy|manifests)\/[^/]+\.ya?ml$/i.test(path) && depth <= 3) return "infra";
  if (ENTRY_BASENAMES.test(base) && depth <= 3) return "entry";
  if (SOURCE_EXT.test(base)) return "source";
  return null;
}

const PRIORITY: Record<FileCategory, number> = { manifest: 0, config: 1, ci: 2, infra: 3, entry: 4, source: 5 };

export type TreeEntry = { path: string; size?: number };
export type Selection = {
  selected: { path: string; category: FileCategory }[];
  skipped: { path: string; reason: string }[];
};

export function selectFiles(entries: TreeEntry[]): Selection {
  const skipped: Selection["skipped"] = [];
  const candidates: { path: string; category: FileCategory; depth: number }[] = [];
  for (const e of entries) {
    const reason = exclusionReason(e.path, e.size);
    if (reason) {
      // Only record skips that a user would care about (not every node_modules file).
      if (reason === "secret" || reason === "too_large") skipped.push({ path: e.path, reason });
      continue;
    }
    const category = categorize(e.path);
    if (category && category !== "source") {
      candidates.push({ path: e.path, category, depth: e.path.split("/").length - 1 });
    }
  }
  candidates.sort((a, b) => PRIORITY[a.category] - PRIORITY[b.category] || a.depth - b.depth || a.path.localeCompare(b.path));

  const selected: Selection["selected"] = [];
  let ci = 0;
  let entry = 0;
  for (const c of candidates) {
    if (selected.length >= BUDGET.maxFiles) break;
    if (c.category === "ci" && ci++ >= 3) continue;
    if (c.category === "entry" && entry++ >= BUDGET.maxSourceFiles) continue;
    selected.push({ path: c.path, category: c.category });
  }
  return { selected, skipped: skipped.slice(0, 50) };
}

/** A compact directory overview: top two levels, filtered. */
export function summarizeTree(entries: TreeEntry[]): string[] {
  const seen = new Set<string>();
  for (const e of entries) {
    if (exclusionReason(e.path, undefined) === "dependency_or_build") continue;
    if (exclusionReason(e.path) === "secret") continue;
    const parts = e.path.split("/");
    seen.add(parts.slice(0, Math.min(parts.length, 3)).join("/"));
    if (seen.size >= BUDGET.maxTreeEntries) break;
  }
  return [...seen].sort();
}
