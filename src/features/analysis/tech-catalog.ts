import type { TECH_CATEGORIES } from "@/schemas/case-study";

type Category = (typeof TECH_CATEGORIES)[number];
export type CatalogEntry = { name: string; category: Category };

/**
 * Dependency name → technology. Matching is exact on the package name, or a
 * prefix match for keys ending in "*" (e.g. "@aws-sdk/*").
 */
export const NPM_CATALOG: Record<string, CatalogEntry> = {
  react: { name: "React", category: "frontend" },
  next: { name: "Next.js", category: "frontend" },
  vue: { name: "Vue", category: "frontend" },
  nuxt: { name: "Nuxt", category: "frontend" },
  svelte: { name: "Svelte", category: "frontend" },
  "@sveltejs/kit": { name: "SvelteKit", category: "frontend" },
  "@angular/core": { name: "Angular", category: "frontend" },
  "solid-js": { name: "SolidJS", category: "frontend" },
  astro: { name: "Astro", category: "frontend" },
  "@remix-run/react": { name: "Remix", category: "frontend" },
  "react-native": { name: "React Native", category: "frontend" },
  expo: { name: "Expo", category: "frontend" },
  electron: { name: "Electron", category: "frontend" },
  tailwindcss: { name: "Tailwind CSS", category: "frontend" },
  "styled-components": { name: "styled-components", category: "frontend" },
  "@mui/material": { name: "Material UI", category: "frontend" },
  "@chakra-ui/react": { name: "Chakra UI", category: "frontend" },
  "framer-motion": { name: "Framer Motion", category: "frontend" },
  three: { name: "Three.js", category: "frontend" },
  d3: { name: "D3", category: "frontend" },
  recharts: { name: "Recharts", category: "frontend" },
  redux: { name: "Redux", category: "frontend" },
  "@reduxjs/toolkit": { name: "Redux Toolkit", category: "frontend" },
  zustand: { name: "Zustand", category: "frontend" },
  "@tanstack/react-query": { name: "TanStack Query", category: "frontend" },
  "react-hook-form": { name: "React Hook Form", category: "frontend" },
  "@radix-ui/*": { name: "Radix UI", category: "frontend" },
  express: { name: "Express", category: "backend" },
  fastify: { name: "Fastify", category: "backend" },
  koa: { name: "Koa", category: "backend" },
  hono: { name: "Hono", category: "backend" },
  "@nestjs/core": { name: "NestJS", category: "backend" },
  "@trpc/server": { name: "tRPC", category: "backend" },
  graphql: { name: "GraphQL", category: "backend" },
  "@apollo/server": { name: "Apollo Server", category: "backend" },
  "apollo-server": { name: "Apollo Server", category: "backend" },
  "socket.io": { name: "Socket.IO", category: "backend" },
  ws: { name: "WebSockets (ws)", category: "backend" },
  zod: { name: "Zod", category: "backend" },
  inngest: { name: "Inngest", category: "backend" },
  bullmq: { name: "BullMQ", category: "backend" },
  "next-auth": { name: "NextAuth.js", category: "backend" },
  "@auth/core": { name: "Auth.js", category: "backend" },
  passport: { name: "Passport", category: "backend" },
  stripe: { name: "Stripe", category: "tools" },
  "@anthropic-ai/sdk": { name: "Claude API", category: "tools" },
  openai: { name: "OpenAI API", category: "tools" },
  langchain: { name: "LangChain", category: "tools" },
  "@langchain/core": { name: "LangChain", category: "tools" },
  prisma: { name: "Prisma", category: "database" },
  "@prisma/client": { name: "Prisma", category: "database" },
  "drizzle-orm": { name: "Drizzle ORM", category: "database" },
  typeorm: { name: "TypeORM", category: "database" },
  sequelize: { name: "Sequelize", category: "database" },
  mongoose: { name: "MongoDB", category: "database" },
  mongodb: { name: "MongoDB", category: "database" },
  pg: { name: "PostgreSQL", category: "database" },
  postgres: { name: "PostgreSQL", category: "database" },
  mysql2: { name: "MySQL", category: "database" },
  "better-sqlite3": { name: "SQLite", category: "database" },
  redis: { name: "Redis", category: "database" },
  ioredis: { name: "Redis", category: "database" },
  "@supabase/supabase-js": { name: "Supabase", category: "cloud" },
  firebase: { name: "Firebase", category: "cloud" },
  "firebase-admin": { name: "Firebase", category: "cloud" },
  "@aws-sdk/*": { name: "AWS", category: "cloud" },
  "aws-sdk": { name: "AWS", category: "cloud" },
  "@google-cloud/*": { name: "Google Cloud", category: "cloud" },
  "@azure/*": { name: "Azure", category: "cloud" },
  "@vercel/*": { name: "Vercel", category: "cloud" },
  "@cloudflare/workers-types": { name: "Cloudflare Workers", category: "cloud" },
  jest: { name: "Jest", category: "testing" },
  vitest: { name: "Vitest", category: "testing" },
  mocha: { name: "Mocha", category: "testing" },
  "@playwright/test": { name: "Playwright", category: "testing" },
  cypress: { name: "Cypress", category: "testing" },
  "@testing-library/react": { name: "Testing Library", category: "testing" },
  storybook: { name: "Storybook", category: "tools" },
  "@storybook/react": { name: "Storybook", category: "tools" },
  typescript: { name: "TypeScript", category: "language" },
  vite: { name: "Vite", category: "tools" },
  webpack: { name: "webpack", category: "tools" },
  esbuild: { name: "esbuild", category: "tools" },
  turbo: { name: "Turborepo", category: "devops" },
  eslint: { name: "ESLint", category: "tools" },
  prettier: { name: "Prettier", category: "tools" },
};

export const PYTHON_CATALOG: Record<string, CatalogEntry> = {
  django: { name: "Django", category: "backend" },
  djangorestframework: { name: "Django REST Framework", category: "backend" },
  flask: { name: "Flask", category: "backend" },
  fastapi: { name: "FastAPI", category: "backend" },
  starlette: { name: "Starlette", category: "backend" },
  celery: { name: "Celery", category: "backend" },
  pydantic: { name: "Pydantic", category: "backend" },
  sqlalchemy: { name: "SQLAlchemy", category: "database" },
  "psycopg2": { name: "PostgreSQL", category: "database" },
  "psycopg2-binary": { name: "PostgreSQL", category: "database" },
  psycopg: { name: "PostgreSQL", category: "database" },
  pymongo: { name: "MongoDB", category: "database" },
  redis: { name: "Redis", category: "database" },
  numpy: { name: "NumPy", category: "tools" },
  pandas: { name: "pandas", category: "tools" },
  "scikit-learn": { name: "scikit-learn", category: "tools" },
  torch: { name: "PyTorch", category: "tools" },
  tensorflow: { name: "TensorFlow", category: "tools" },
  transformers: { name: "Hugging Face Transformers", category: "tools" },
  anthropic: { name: "Claude API", category: "tools" },
  openai: { name: "OpenAI API", category: "tools" },
  langchain: { name: "LangChain", category: "tools" },
  streamlit: { name: "Streamlit", category: "frontend" },
  pytest: { name: "pytest", category: "testing" },
  boto3: { name: "AWS", category: "cloud" },
  typer: { name: "Typer", category: "tools" },
  click: { name: "Click", category: "tools" },
};

export const GO_CATALOG: Record<string, CatalogEntry> = {
  "github.com/gin-gonic/gin": { name: "Gin", category: "backend" },
  "github.com/labstack/echo": { name: "Echo", category: "backend" },
  "github.com/gofiber/fiber": { name: "Fiber", category: "backend" },
  "github.com/go-chi/chi": { name: "chi", category: "backend" },
  "gorm.io/gorm": { name: "GORM", category: "database" },
  "github.com/jackc/pgx": { name: "PostgreSQL", category: "database" },
  "github.com/lib/pq": { name: "PostgreSQL", category: "database" },
  "github.com/redis/go-redis": { name: "Redis", category: "database" },
  "google.golang.org/grpc": { name: "gRPC", category: "backend" },
  "github.com/spf13/cobra": { name: "Cobra", category: "tools" },
  "github.com/stretchr/testify": { name: "Testify", category: "testing" },
  "github.com/aws/aws-sdk-go": { name: "AWS", category: "cloud" },
};

export const RUST_CATALOG: Record<string, CatalogEntry> = {
  tokio: { name: "Tokio", category: "backend" },
  axum: { name: "Axum", category: "backend" },
  "actix-web": { name: "Actix Web", category: "backend" },
  rocket: { name: "Rocket", category: "backend" },
  serde: { name: "Serde", category: "tools" },
  sqlx: { name: "SQLx", category: "database" },
  diesel: { name: "Diesel", category: "database" },
  clap: { name: "clap", category: "tools" },
  tauri: { name: "Tauri", category: "frontend" },
  wasm_bindgen: { name: "WebAssembly", category: "frontend" },
  "wasm-bindgen": { name: "WebAssembly", category: "frontend" },
};

export const RUBY_CATALOG: Record<string, CatalogEntry> = {
  rails: { name: "Ruby on Rails", category: "backend" },
  sinatra: { name: "Sinatra", category: "backend" },
  sidekiq: { name: "Sidekiq", category: "backend" },
  rspec: { name: "RSpec", category: "testing" },
  "rspec-rails": { name: "RSpec", category: "testing" },
  pg: { name: "PostgreSQL", category: "database" },
};

export const PHP_CATALOG: Record<string, CatalogEntry> = {
  "laravel/framework": { name: "Laravel", category: "backend" },
  "symfony/framework-bundle": { name: "Symfony", category: "backend" },
  "phpunit/phpunit": { name: "PHPUnit", category: "testing" },
};

export const JVM_CATALOG: Record<string, CatalogEntry> = {
  "spring-boot": { name: "Spring Boot", category: "backend" },
  "junit": { name: "JUnit", category: "testing" },
  "ktor": { name: "Ktor", category: "backend" },
  "hibernate": { name: "Hibernate", category: "database" },
  "postgresql": { name: "PostgreSQL", category: "database" },
};

/** GitHub linguist language names we treat as non-programming (markup/config). */
export const NON_PROGRAMMING_LANGUAGES = new Set([
  "HTML", "CSS", "SCSS", "Sass", "Less", "Markdown", "MDX", "JSON", "YAML", "TOML", "Dockerfile",
  "Makefile", "Procfile", "Jupyter Notebook", "TeX", "Batchfile",
]);

export function lookup(catalog: Record<string, CatalogEntry>, dep: string): CatalogEntry | null {
  const exact = catalog[dep];
  if (exact) return exact;
  for (const [key, entry] of Object.entries(catalog)) {
    if (key.endsWith("*") && dep.startsWith(key.slice(0, -1))) return entry;
    if (!key.endsWith("*") && dep.startsWith(`${key}/`) && key.includes(".")) return entry; // go module sub-paths
  }
  return null;
}
