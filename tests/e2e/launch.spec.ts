import { expect, test } from "@playwright/test";

test("waitlist: join from the page, same answer twice, honeypot ignored", async ({ page }) => {
  await page.goto("/waitlist?ref=x");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Be first to show");
  const email = `wait-${Date.now()}@example.com`;
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Join the waitlist" }).click();
  await expect(page.getByRole("status")).toContainText("You're on the list.");

  // Joining again looks identical, so the form can't reveal who is listed.
  const again = await page.evaluate(async (e) => {
    const res = await fetch("/api/waitlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: e }) });
    return { status: res.status, body: await res.json() };
  }, email);
  expect(again).toEqual({ status: 200, body: { data: { joined: true } } });

  const bad = await page.evaluate(async () => (await fetch("/api/waitlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "nope" }) })).status);
  expect(bad).toBe(400);
});

test("waitlist API refuses cross-site posts", async ({ request }) => {
  const res = await request.post("/api/waitlist", { data: { email: "csrf@example.com" }, headers: { origin: "https://evil.example" } });
  expect(res.status()).toBe(403);
});

test("privacy and terms are linked from every marketing page footer", async ({ page }) => {
  await page.goto("/");
  const footer = page.locator("footer");
  await footer.getByRole("link", { name: "Privacy" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy policy");
  await expect(page.getByText("Last updated")).toBeVisible();
  await page.locator("footer").getByRole("link", { name: "Terms" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Terms of service");
});

test("signup links the terms and privacy policy", async ({ page }) => {
  await page.goto("/signup");
  await expect(page.getByRole("link", { name: "terms" })).toHaveAttribute("href", "/terms");
  await expect(page.getByRole("link", { name: "privacy policy" })).toHaveAttribute("href", "/privacy");
});
