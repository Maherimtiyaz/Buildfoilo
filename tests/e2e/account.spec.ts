import { expect, test } from "@playwright/test";

test("forgot-password flow answers generically and explains missing email delivery", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page).toHaveURL(/\/forgot-password/);
  await page.getByLabel("Email").fill("someone-who-does-not-exist@example.com");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("Check your inbox")).toBeVisible();
  await expect(page.getByText("Email delivery isn't configured on this deployment")).toBeVisible();
});

test("reset-password rejects invalid links", async ({ page }) => {
  await page.goto("/reset-password?token=definitely-not-a-valid-token");
  await page.getByLabel("New password", { exact: true }).fill("brand-new-password-1");
  await page.getByLabel("Confirm new password").fill("brand-new-password-1");
  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(page.getByText(/invalid or has expired/)).toBeVisible();
});

test("settings: unverified email notice, sessions list and data export", async ({ page }) => {
  const email = `acct-${Date.now()}@example.com`;
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Account Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("account-password-1");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/dashboard**");
  await expect(page.getByText("Confirm your email address").filter({ visible: true })).toBeVisible();

  await page.goto("/dashboard/settings");
  await expect(page.getByText("Not verified").filter({ visible: true })).toBeVisible();
  await expect(page.getByText("This device").filter({ visible: true })).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download my data" }).filter({ visible: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^buildfolio-.+\.json$/);
  const body = JSON.parse(await (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString()));
  expect(body.format).toBe("buildfolio-export/v1");
  expect(body.profile.email).toBe(email);
  expect(JSON.stringify(body)).not.toContain("passwordHash");
});
