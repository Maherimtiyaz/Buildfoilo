import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** Fail on serious/critical WCAG 2.1 A/AA violations; print a readable summary. */
async function audit(page: Page, label: string) {
  await page.waitForLoadState("networkidle");
  // Let entrance animations finish so contrast is measured on final colors.
  await page.waitForTimeout(800);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  const summary = serious.map((v) => `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.slice(0, 4).map((n) => `${n.target.join(" ")} ${n.html.slice(0, 160)}`).join("\n  ")}`);
  expect(summary, `${label}\n${summary.join("\n")}`).toEqual([]);
}

test.describe("accessibility", () => {
  for (const path of ["/", "/features", "/how-it-works", "/pricing", "/examples", "/login", "/signup", "/forgot-password", "/waitlist", "/privacy", "/terms"]) {
    test(`public page ${path}`, async ({ page }) => {
      await page.goto(path);
      await audit(page, path);
    });
  }

  test("dashboard and public portfolio (dark and light)", async ({ page, browser }) => {
    const email = `a11y-${Date.now()}@example.com`;
    await page.goto("/signup");
    await page.getByLabel("Name").fill("Ally Tester");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("a11y-password-123");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL("**/dashboard**");
    await page.evaluate(async () => {
      await fetch("/api/github/demo", { method: "POST" });
      const repos = (await (await fetch("/api/github/repositories")).json()).data.repositories;
      await fetch("/api/repositories/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: repos.map((r: { id: string }) => r.id) }) });
      const projects = (await (await fetch("/api/projects")).json()).data.projects;
      for (const p of projects) await fetch(`/api/projects/${p.id}/publish`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ published: true }) });
      await fetch("/api/portfolio/publish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ published: true }) });
    });
    const projectId = await page.evaluate(async () => (await (await fetch("/api/projects")).json()).data.projects[0].id);
    const username = await page.evaluate(async () => (await (await fetch("/api/portfolio")).json()).data.profile.username);

    for (const path of ["/dashboard", "/dashboard/projects", "/dashboard/projects?tab=repositories", `/dashboard/projects/${projectId}`, "/dashboard/analysis?tab=technology", "/dashboard/portfolio", "/dashboard/analytics", "/dashboard/settings"]) {
      await page.goto(path);
      await audit(page, path);
    }
    // Light app theme
    await page.getByRole("button", { name: "Switch to light theme" }).click();
    await page.goto("/dashboard");
    await audit(page, "/dashboard (light)");

    const anon = await (await browser.newContext()).newPage();
    await anon.goto(`/@${username}`);
    await audit(anon, "public portfolio (dark)");
  });
});
