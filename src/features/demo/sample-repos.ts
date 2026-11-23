/**
 * SAMPLE DATA for demo mode.
 *
 * These repositories are fictional and are always labelled "Sample data" in the
 * UI. They exist so the whole workflow (import → analyse → edit → publish) can
 * be tried without GitHub or Anthropic credentials. Negative ids keep them from
 * ever colliding with real GitHub repository ids.
 */
export type DemoRepository = {
  id: number;
  name: string;
  description: string;
  primaryLanguage: string;
  languages: Record<string, number>;
  topics: string[];
  stars: number;
  forks: number;
  license: string | null;
  createdAt: string;
  pushedAt: string;
  readme: string;
  files: { path: string; content: string }[];
  tree: string[];
  commits: { sha: string; message: string; date: string }[];
  releases: { id: number; tag: string; name: string; body: string; publishedAt: string }[];
};

const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 3600 * 1000).toISOString();

export const DEMO_REPOSITORIES: DemoRepository[] = [
  {
    id: -1001,
    name: "sample-queue-dashboard",
    description: "Sample project: a realtime dashboard for monitoring background job queues.",
    primaryLanguage: "TypeScript",
    languages: { TypeScript: 182_400, CSS: 9_200, JavaScript: 3_100 },
    topics: ["nextjs", "redis", "dashboard", "sample"],
    stars: 0,
    forks: 0,
    license: "MIT",
    createdAt: daysAgo(240),
    pushedAt: daysAgo(6),
    readme: `# Queue Dashboard (sample)

A web dashboard that shows the state of BullMQ job queues in real time: waiting, active, failed and completed jobs, with retry and inspection actions.

## Features

- Live queue counts streamed over Server-Sent Events
- Inspect job payloads and stack traces for failed jobs
- Retry or remove failed jobs in bulk
- Role-based access with GitHub sign-in
- Dark and light themes

## Getting started

\`\`\`bash
docker compose up -d redis postgres
npm install && npm run dev
\`\`\`
`,
    files: [
      {
        path: "package.json",
        content: JSON.stringify(
          {
            name: "queue-dashboard",
            dependencies: { next: "15.1.0", react: "19.0.0", bullmq: "5.12.0", ioredis: "5.4.1", "drizzle-orm": "0.36.0", postgres: "3.4.4", zod: "3.23.8", "next-auth": "5.0.0", tailwindcss: "4.0.0" },
            devDependencies: { typescript: "5.6.0", vitest: "2.1.0", "@playwright/test": "1.48.0", eslint: "9.0.0" },
          },
          null,
          2,
        ),
      },
      { path: "docker-compose.yml", content: "services:\n  redis:\n    image: redis:7\n  postgres:\n    image: postgres:16\n" },
      { path: ".github/workflows/ci.yml", content: "name: CI\non: [push]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: npm ci && npm test\n" },
      { path: "vercel.json", content: '{ "framework": "nextjs" }' },
      { path: "tsconfig.json", content: '{ "compilerOptions": { "strict": true } }' },
      {
        path: "src/app/api/queues/stream/route.ts",
        content:
          "// Streams queue counts to the browser every 2s using Server-Sent Events.\nexport async function GET() {\n  const stream = new ReadableStream({ async start(controller) { /* ... */ } });\n  return new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } });\n}\n",
      },
    ],
    tree: ["src/app", "src/app/api", "src/app/api/queues", "src/components", "src/lib", "src/lib/queues.ts", "tests", "docker-compose.yml", "package.json"],
    commits: [
      { sha: "a1b2c3d4e5", message: "Stream queue counts over SSE instead of polling", date: daysAgo(6) },
      { sha: "b2c3d4e5f6", message: "Add bulk retry for failed jobs", date: daysAgo(20) },
      { sha: "c3d4e5f6a7", message: "fix: avoid double-counting delayed jobs", date: daysAgo(34) },
      { sha: "d4e5f6a7b8", message: "Add Playwright smoke test for the queue list", date: daysAgo(51) },
      { sha: "e5f6a7b8c9", message: "feat: GitHub sign-in with role checks", date: daysAgo(80) },
    ],
    releases: [
      { id: -2001, tag: "v1.1.0", name: "v1.1.0", body: "- feat: bulk retry for failed jobs\n- fix: delayed jobs counted twice\n- Faster queue list rendering", publishedAt: daysAgo(18) },
      { id: -2002, tag: "v1.0.0", name: "First release", body: "Initial release with live queue counts and job inspection.", publishedAt: daysAgo(90) },
    ],
  },
  {
    id: -1002,
    name: "sample-recipe-api",
    description: "Sample project: a REST API for recipes with full-text search.",
    primaryLanguage: "Python",
    languages: { Python: 96_300, Dockerfile: 600, Shell: 900 },
    topics: ["fastapi", "postgresql", "api", "sample"],
    stars: 0,
    forks: 0,
    license: "Apache-2.0",
    createdAt: daysAgo(420),
    pushedAt: daysAgo(45),
    readme: `# Recipe API (sample)

A FastAPI service that stores recipes in PostgreSQL and supports full-text search over ingredients and instructions.

## Features

- CRUD endpoints for recipes and ingredients
- Full-text search using PostgreSQL tsvector columns
- JWT authentication
- OpenAPI documentation generated from Pydantic models
`,
    files: [
      { path: "requirements.txt", content: "fastapi==0.115.0\nuvicorn==0.30.0\nsqlalchemy==2.0.35\npsycopg2-binary==2.9.9\npydantic==2.9.0\npytest==8.3.0\n" },
      { path: "Dockerfile", content: "FROM python:3.12-slim\nCOPY . /app\nRUN pip install -r /app/requirements.txt\nCMD [\"uvicorn\", \"app.main:app\"]\n" },
      { path: "fly.toml", content: "app = 'recipe-api'\n" },
      { path: "app/main.py", content: "from fastapi import FastAPI\n\napp = FastAPI(title='Recipe API')\n\n@app.get('/recipes/search')\ndef search(q: str):\n    ...\n" },
    ],
    tree: ["app", "app/main.py", "app/models.py", "app/search.py", "tests", "Dockerfile", "requirements.txt"],
    commits: [
      { sha: "f6a7b8c9d0", message: "Use tsvector index for ingredient search", date: daysAgo(45) },
      { sha: "a7b8c9d0e1", message: "Add pagination to list endpoints", date: daysAgo(70) },
      { sha: "b8c9d0e1f2", message: "Initial FastAPI app", date: daysAgo(400) },
    ],
    releases: [],
  },
  {
    id: -1003,
    name: "sample-cli-notes",
    description: "Sample project: a fast command-line notes tool with fuzzy search.",
    primaryLanguage: "Rust",
    languages: { Rust: 54_100 },
    topics: ["cli", "rust", "sample"],
    stars: 0,
    forks: 0,
    license: "MIT",
    createdAt: daysAgo(150),
    pushedAt: daysAgo(12),
    readme: "# notes (sample)\n\nA small command-line tool for taking and searching plain-text notes.\n",
    files: [
      { path: "Cargo.toml", content: "[package]\nname = \"notes\"\n\n[dependencies]\nclap = \"4\"\nserde = \"1\"\ntokio = \"1\"\n" },
      { path: "src/main.rs", content: "use clap::Parser;\n\nfn main() {\n    // parse args and dispatch subcommands\n}\n" },
    ],
    tree: ["src", "src/main.rs", "src/search.rs", "Cargo.toml"],
    commits: [
      { sha: "c9d0e1f2a3", message: "Add fuzzy search", date: daysAgo(12) },
      { sha: "d0e1f2a3b4", message: "First version", date: daysAgo(150) },
    ],
    releases: [],
  },
];

export function getDemoRepository(githubRepoId: number): DemoRepository | undefined {
  return DEMO_REPOSITORIES.find((r) => r.id === githubRepoId);
}
