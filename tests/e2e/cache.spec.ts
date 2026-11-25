import { expect, test } from "@playwright/test";

/**
 * The public portfolio is served from a cache for anonymous visitors. These
 * checks prove writes invalidate it immediately (no stale pages), including
 * unpublishing, which must take effect at once.
 */
test("public portfolio cache is invalidated by edits, hiding and unpublishing", async ({ page, browser }) => {
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Cache Tester");
  await page.getByLabel("Email").fill(`cache-${Date.now()}@example.com`);
  await page.getByLabel("Password").fill("cache-password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/dashboard**");

  const call = (method: string, url: string, body?: unknown) =>
    page.evaluate(async ([m, u, b]) => (await fetch(u as string, { method: m as string, headers: { "Content-Type": "application/json" }, body: b ? JSON.stringify(b) : undefined })).status, [method, url, body] as const);
  const { username, projectId } = await page.evaluate(async () => {
    await fetch("/api/github/demo", { method: "POST" });
    const repos = (await (await fetch("/api/github/repositories")).json()).data.repositories;
    await fetch("/api/repositories/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: [repos[0].id] }) });
    const projects = (await (await fetch("/api/projects")).json()).data.projects;
    return { username: (await (await fetch("/api/portfolio")).json()).data.profile.username as string, projectId: projects[0].id as string };
  });
  expect(await call("POST", `/api/projects/${projectId}/publish`, { published: true })).toBe(200);
  expect(await call("PATCH", "/api/portfolio", { headline: "Headline version one" })).toBe(200);
  expect(await call("POST", "/api/portfolio/publish", { published: true })).toBe(200);

  const anon = await (await browser.newContext()).newPage();
  const view = async () => {
    const res = await anon.goto(`/@${username}`);
    return { status: res?.status(), html: await anon.content() };
  };

  let v = await view();
  expect(v.status, `first anonymous view of /@${username}: ${v.html.slice(0, 300)}`).toBe(200);
  expect(v.html).toContain("Headline version one");
  await view(); // second hit is served from cache

  await call("PATCH", "/api/portfolio", { headline: "Headline version two" });
  v = await view();
  expect(v.html).toContain("Headline version two");
  expect(v.html).not.toContain("Headline version one");

  await call("PATCH", `/api/projects/${projectId}`, { hidden: true });
  v = await view();
  expect(v.html).not.toContain("Read case study");

  await call("POST", "/api/portfolio/publish", { published: false });
  v = await view();
  expect(v.status).toBe(404);
});
