import os from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * E2E tests run against a dedicated database with GitHub OAuth configured with
 * dummy credentials (to exercise the OAuth redirect/state checks) and demo mode
 * forced on, so the full workflow runs on sample repositories. No real GitHub
 * or Claude calls are made: ANTHROPIC_API_KEY is unset, so analysis uses the
 * evidence-only analyzer.
 */
const PORT = 3100;
const DATABASE_URL = process.env.E2E_DATABASE_URL ?? "postgres://buildfolio:buildfolio@localhost:5432/buildfolio_e2e";

export default defineConfig({
  testDir: "./tests/e2e",
  // Keep artifacts out of the project so the dev server's file watcher doesn't reload pages mid-test.
  outputDir: path.join(os.tmpdir(), "buildfolio-e2e-results"),
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? "github" : "list",
  globalSetup: "./tests/e2e/global-setup.ts",
  use: { baseURL: `http://localhost:${PORT}`, trace: "off" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: undefined } },
  ],
  webServer: {
    // Production build: realistic, and immune to dev-server HMR reloads mid-test.
    command: `npx tsx scripts/migrate.ts && npx next build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 600_000,
    env: {
      DATABASE_URL,
      APP_URL: `http://localhost:${PORT}`,
      ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
      GITHUB_CLIENT_ID: "e2e-client-id",
      GITHUB_CLIENT_SECRET: "e2e-client-secret",
      ENABLE_DEMO_MODE: "true",
      ANTHROPIC_API_KEY: "",
      NEXT_TELEMETRY_DISABLED: "1",
      CRON_SECRET: "e2e-cron-secret-0123456789",
    },
  },
});
