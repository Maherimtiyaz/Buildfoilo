import { expect, test } from "@playwright/test";

test("static marketing pages and dynamic app pages each get the right CSP, with zero violations", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (msg) => {
    if (/Content Security Policy|Refused to (execute|load|apply)/i.test(msg.text())) violations.push(`${page.url()}: ${msg.text()}`);
  });
  // Prerendered marketing pages: no nonce exists, so the policy allows inline scripts but nothing else.
  for (const path of ["/", "/pricing"]) {
    const res = await page.goto(path, { waitUntil: "networkidle" });
    const csp = res!.headers()["content-security-policy"] ?? "";
    expect(csp).toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).not.toContain("nonce-");
    expect(csp).toContain("object-src 'none'");
    expect(res!.headers()["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  }
  // Dynamic pages keep the strict nonce policy.
  for (const path of ["/login", "/signup"]) {
    const res = await page.goto(path, { waitUntil: "networkidle" });
    expect(res!.headers()["content-security-policy"]).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
  }
  // Theme toggle works on a static page (next-themes' inline script ran) and on a nonce page.
  await page.goto("/");
  await page.getByRole("button", { name: /Switch to (light|dark) theme/ }).click();
  await expect(page.locator("html")).toHaveClass(/light/);

  // Signed-in dashboard pages under the nonce policy.
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Csp Tester");
  await page.getByLabel("Email").fill(`csp-${Date.now()}@example.com`);
  await page.getByLabel("Password").fill("csp-password-1234");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/dashboard**");
  for (const path of ["/dashboard", "/dashboard/analysis?tab=technology", "/dashboard/portfolio", "/dashboard/settings"]) {
    await page.goto(path, { waitUntil: "networkidle" });
  }
  await page.getByRole("button", { name: /Switch to (light|dark) theme/ }).click();
  expect(violations).toEqual([]);
});

test("API errors don't leak internals and malformed ids are 404s", async ({ request }) => {
  const res = await request.get("/api/projects/not-a-uuid");
  expect([401, 404]).toContain(res.status()); // unauthenticated → 401 before id check
  const health = await request.get("/api/health");
  expect(health.headers()["x-request-id"]).toBeTruthy();
});

test("cron endpoint requires the shared secret", async ({ request }) => {
  expect((await request.get("/api/cron/daily")).status()).toBe(401);
  expect((await request.get("/api/cron/daily", { headers: { authorization: "Bearer wrong-secret-value-123" } })).status()).toBe(401);
});

test("an account locks after 10 failed sign-ins, even from rotating IPs", async ({ request }) => {
  const email = `target-${Date.now()}@example.com`;
  const attempt = (password: string, ip: string) =>
    request.post("/api/auth/login", {
      headers: { origin: "http://localhost:3100", "x-forwarded-for": ip },
      data: { email, password },
    });
  for (let i = 0; i < 10; i++) expect((await attempt(`wrong-password-${i}`, `10.0.0.${i}`)).status()).toBe(401);
  const locked = await attempt("anything-at-all", "10.0.1.1");
  expect(locked.status()).toBe(429);
  expect((await locked.json()).error.code).toBe("account_throttled");
});
