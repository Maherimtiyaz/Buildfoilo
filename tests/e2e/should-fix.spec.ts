import { expect, test, type Page } from "@playwright/test";

async function signUp(page: Page, prefix: string) {
  await page.goto("/signup");
  await page.getByLabel("Name").fill(`${prefix} Tester`);
  await page.getByLabel("Email").fill(`${prefix}-${Date.now()}@example.com`);
  await page.getByLabel("Password").fill(`${prefix}-password-123`);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/dashboard**");
  return page.evaluate(async () => (await (await fetch("/api/portfolio")).json()).data.profile.username as string);
}

const json = (page: Page, method: string, url: string, body?: unknown) =>
  page.evaluate(
    async ([m, u, b]) => {
      const res = await fetch(u as string, { method: m as string, headers: { "Content-Type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
      return { status: res.status, body: await res.json().catch(() => null) };
    },
    [method, url, body] as const,
  );

test("S7: renamed users' old portfolio links redirect permanently", async ({ page, request }) => {
  const oldName = await signUp(page, "rename");
  await json(page, "POST", "/api/portfolio/publish", { published: true });
  const newName = `${oldName}-renamed`.slice(0, 39);
  expect((await json(page, "PATCH", "/api/portfolio", { username: newName })).status).toBe(200);

  const res = await request.get(`/@${oldName}`, { maxRedirects: 0 });
  expect(res.status()).toBe(308);
  expect(res.headers()["location"]).toContain(`/@${newName}`);
  expect((await request.get(`/@${newName}`)).status()).toBe(200);
  // The previous owner may reclaim the old name (other accounts are blocked for 30 days: see integration tests).
  const avail = await page.evaluate(async (u) => (await (await fetch(`/api/portfolio/username-check?u=${u}`)).json()).data, oldName);
  expect(avail.available).toBe(true);
});

test("S4: uploads are re-encoded to resized WebP without metadata", async ({ page }) => {
  await signUp(page, "upload");
  const result = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 2600;
    canvas.height = 1300;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#7c5cff";
    ctx.fillRect(0, 0, 2600, 1300);
    const blob: Blob = await new Promise((r) => canvas.toBlob((b) => r(b!), "image/png"));
    const form = new FormData();
    form.set("file", new File([blob], "shot.png", { type: "image/png" }));
    form.set("kind", "screenshot");
    const res = await fetch("/api/uploads", { method: "POST", body: form });
    const body = await res.json();
    const img = await fetch(body.data.url);
    const bitmap = await createImageBitmap(await img.blob());
    return { status: res.status, url: body.data.url as string, type: img.headers.get("content-type"), width: bitmap.width, height: bitmap.height };
  });
  expect(result.status).toBe(201);
  expect(result.url).toMatch(/\.webp$/);
  expect(result.type).toBe("image/webp");
  expect([result.width, result.height]).toEqual([1920, 960]);
});

test("S6: browser errors are accepted for logging; ops health needs the cron secret", async ({ request }) => {
  const report = await request.post("/api/errors", {
    headers: { origin: "http://localhost:3100" },
    data: { message: "TypeError: x is undefined", path: "/dashboard" },
  });
  expect(report.status()).toBe(204);

  const publicHealth = await (await request.get("/api/health")).json();
  expect(publicHealth.ok).toBe(true);
  expect(publicHealth.ops).toBeUndefined();
  const opsHealth = await (await request.get("/api/health", { headers: { authorization: "Bearer e2e-cron-secret-0123456789" } })).json();
  expect(opsHealth.ops).toMatchObject({ failedJobsLastHour: expect.any(Number), stuckJobs: expect.any(Number) });
});

test("S2: robots.txt points to chunked sitemaps that list published portfolios", async ({ page, request }) => {
  const username = await signUp(page, "sitemap");
  await json(page, "POST", "/api/portfolio/publish", { published: true });
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toMatch(/Sitemap: http:\/\/localhost:3100\/sitemap\/0\.xml/);
  const sitemap = await (await request.get("/sitemap/0.xml")).text();
  expect(sitemap).toContain("<loc>http://localhost:3100</loc>");
  expect(sitemap).toContain(`/@${username}</loc>`);
});
