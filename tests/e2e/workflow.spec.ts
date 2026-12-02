import { expect, test, type Page } from "@playwright/test";

const email = `e2e-${Date.now()}@example.com`;
const password = "e2e-password-123";
let username = "";

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard**");
}

test.describe.serial("core workflow", () => {
  test("user can sign up and lands on the onboarding dashboard", async ({ page }) => {
    await page.goto("/signup");
    await page.getByLabel("Name").fill("E2E Developer");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL("**/dashboard**");
    await expect(page.getByRole("heading", { name: /Welcome, E2E/ })).toBeVisible();
    await expect(page.getByText("Getting started")).toBeVisible();
    username = await page.evaluate(async () => (await (await fetch("/api/portfolio")).json()).data.profile.username);
    expect(username).toMatch(/^e2e-/);
  });

  test("signup validates input client-side", async ({ page }) => {
    await page.goto("/signup");
    await page.getByLabel("Email").fill("not-an-email");
    await page.getByLabel("Password").fill("short");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Enter a valid email")).toBeVisible();
    await expect(page.getByText("Use at least 10 characters")).toBeVisible();
  });

  test("GitHub connection: OAuth redirect requests minimal scopes and validates state", async ({ page, request }) => {
    await signIn(page);
    const res = await page.request.get("/api/auth/github?next=/dashboard", { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    const location = new URL(res.headers()["location"]!);
    expect(location.origin + location.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(location.searchParams.get("scope")).toBe("read:user user:email");
    expect(location.searchParams.get("client_id")).toBe("e2e-client-id");
    expect(location.searchParams.get("state")!.length).toBeGreaterThan(20);

    const priv = await page.request.get("/api/auth/github?private=1", { maxRedirects: 0 });
    expect(new URL(priv.headers()["location"]!).searchParams.get("scope")).toContain("repo");

    // A forged callback (state doesn't match the cookie) is rejected.
    const forged = await request.get("/api/auth/github/callback?code=abc&state=forged-state-value-1234567890", { maxRedirects: 0 });
    expect(forged.status()).toBe(307);
    expect(forged.headers()["location"]).toContain("/login?error=oauth_state");
  });

  test("repository import: load sample repositories, select and import", async ({ page }) => {
    await signIn(page);
    await page.goto("/dashboard/projects?tab=repositories");
    await page.getByRole("button", { name: "Load sample repositories" }).click();
    await expect(page.getByRole("button", { name: "sample-queue-dashboard" })).toBeVisible();
    await expect(page.getByText("Sample data").first()).toBeVisible();

    await page.getByLabel("Select sample-recipe-api").click();
    await expect(page.getByText("1 selected")).toBeVisible();
    await page.getByRole("button", { name: "Import", exact: true }).click();
    await expect(page.getByText(/Imported 1 project/)).toBeVisible();
  });

  test("project analysis runs in the background and completes", async ({ page }) => {
    await signIn(page);
    await page.goto("/dashboard/projects?tab=repositories");
    await page.getByLabel("Select sample-queue-dashboard").click();
    await page.getByRole("button", { name: /Analyze 1/ }).click();
    await expect(page.getByText(/Analyzing 1 repository/)).toBeVisible();
    const card = page.locator("li", { has: page.getByRole("button", { name: "sample-queue-dashboard" }) });
    await expect(card.getByText("Analyzed")).toBeVisible({ timeout: 30_000 });
  });

  test("case study editing autosaves and persists", async ({ page }) => {
    await signIn(page);
    await page.goto("/dashboard/projects");
    await page.getByRole("link", { name: /Sample Queue Dashboard/ }).click();
    await expect(page.getByLabel("Project title").filter({ visible: true })).toHaveValue("Sample Queue Dashboard");
    await expect(page.getByText("From repository evidence").first()).toBeVisible();

    const problem = page.getByLabel("Problem content (markdown)").filter({ visible: true });
    await problem.fill("Teams had no visibility into **stuck jobs**.");
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    await page.getByLabel("Project title").filter({ visible: true }).fill("Queue Dashboard");
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();

    await page.getByLabel("Published").click();
    await expect(page.getByText("Project published")).toBeVisible();

    await page.reload();
    await expect(page.getByLabel("Project title").filter({ visible: true })).toHaveValue("Queue Dashboard");
    await expect(page.locator("section", { hasText: "Teams had no visibility" }).getByText("Written by you").filter({ visible: true })).toHaveCount(1);
  });

  test("portfolio publishing: customize, publish and share", async ({ page }) => {
    await signIn(page);
    await page.goto("/dashboard/portfolio");
    await page.getByLabel("Professional headline").fill("Backend engineer who ships");
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    await page.getByRole("tab", { name: "Appearance" }).click();
    await page.getByRole("button", { name: "light", exact: true }).click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    await page.getByLabel("Publish portfolio").click();
    await expect(page.getByText("Portfolio published")).toBeVisible();
    await expect(page.getByText("Your portfolio is live")).toBeVisible();
  });

  test("public portfolio renders without authentication", async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const res = await page.goto(`/@${username}`);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: "E2E Developer" })).toBeVisible();
    await expect(page.getByText("Backend engineer who ships", { exact: true })).toBeVisible();
    await expect(page.locator(".pf-light")).toBeVisible();
    await page.getByRole("link", { name: /Queue Dashboard/ }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "Queue Dashboard" })).toBeVisible();
    await expect(page.getByText("Teams had no visibility into")).toBeVisible();
    await expect(page.getByText("Sample data")).toBeVisible();

    // SEO metadata
    await expect(page).toHaveTitle(/Queue Dashboard — E2E Developer/);
    // Unpublished imported project is not public
    const hidden = await page.request.get(`/@${username}/sample-recipe-api`);
    expect(hidden.status()).toBe(404);
    // Dashboard requires auth
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
    await ctx.close();
  });
});
