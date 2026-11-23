import { expect, test } from "@playwright/test";

test("projects can be reordered with the keyboard (drag-and-drop handle) and the order persists", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Order Tester");
  await page.getByLabel("Email").fill(`order-${Date.now()}@example.com`);
  await page.getByLabel("Password").fill("order-password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/dashboard**");
  await page.evaluate(async () => {
    await fetch("/api/github/demo", { method: "POST" });
    const repos = (await (await fetch("/api/github/repositories")).json()).data.repositories;
    await fetch("/api/repositories/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: repos.map((r: { id: string }) => r.id) }) });
  });
  const order = async () => page.evaluate(async () => (await (await fetch("/api/projects")).json()).data.projects.map((p: { title: string }) => p.title));
  const before = await order();

  await page.goto("/dashboard/projects");
  const handle = page.getByRole("button", { name: `Reorder ${before[0]}` }).filter({ visible: true });
  await handle.focus();
  // dnd-kit animates between steps; give each key press a beat.
  await page.keyboard.press("Space");
  await page.waitForTimeout(250);
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(400);
  await page.keyboard.press("Space");

  await expect.poll(order).toEqual([before[1], before[0], before[2]]);
  await page.reload();
  await expect(page.getByRole("heading", { level: 3 }).filter({ visible: true }).first()).toHaveText(before[1]);
});
