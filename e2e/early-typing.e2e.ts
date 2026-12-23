import { expect, test, type Page } from "@playwright/test";
import { register, visitor } from "./helpers";

/** Opens a page whose scripts wait until `release` is called, as on a slow connection. */
async function slowly(page: Page, path: string) {
  let release = () => {};
  const held = new Promise<void>((done) => { release = done; });
  await page.route(/\/_next\/static\/.*\.js/, async (route) => { await held; await route.continue(); });
  await page.goto(path, { waitUntil: "commit" });
  return release;
}

test("text typed before the page has loaded is kept in every kind of form", async ({ browser, browserName }) => {
  test.skip(browserName === "webkit", "WebKit shows nothing until the held scripts arrive");
  const page = await visitor(browser);
  let release = await slowly(page, "/login");
  await page.getByLabel("Email address").fill(`nobody-${Date.now()}@example.org`);
  await page.getByLabel("Password").fill("not the password");
  await expect(page.locator("form button[type=submit]")).toBeDisabled();
  release();
  await page.locator("form button[type=submit]").click();
  await expect(page.locator("#auth-error-region")).toHaveText("Invalid email or password");
  await expect(page.getByLabel("Password")).toHaveValue("not the password");
  await page.unrouteAll();

  release = await slowly(page, "/");
  const digits = page.getByLabel(/^Code digit/);
  for (const [i, d] of [..."123456"].entries()) await digits.nth(i).fill(d);
  release();
  await page.getByRole("button", { name: "Let me in" }).click();
  await page.waitForURL("**/play/123456");
  await page.unrouteAll();

  await register(page, "Early");
  release = await slowly(page, "/classes");
  await page.getByLabel("Class name").fill("Early birds");
  release();
  await page.getByRole("button", { name: "Create class" }).click();
  await expect(page.getByRole("link", { name: "Early birds" })).toBeVisible();
});
