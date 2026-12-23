import { expect, test } from "@playwright/test";
import { both, desk, hasWebGL, shot, visitor, watch } from "./helpers";

test("public pages render at phone and projector sizes", async ({ browser }) => {
  const page = await visitor(browser);
  const problems: string[] = [];
  watch(page, problems);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Ask the/ })).toBeVisible();
  await page.locator("#how-it-works").scrollIntoViewIfNeeded();
  await page.waitForTimeout(8500);
  await both(page, "landing");
  for (const [path, name] of [["/demo", "demo"], ["/login", "login"], ["/account/forgot", "forgot"], ["/account/reset?token=nope", "reset"], ["/account/verify?token=nope", "verify"], ["/docs", "docs"], ["/play/000000", "no-room"]]) {
    await page.goto(path);
    await page.waitForTimeout(700);
    if (path === "/docs" || path === "/play/000000") await shot(page, `${name}-1440`);
    else await both(page, name);
  }
  // A bad token and an unknown room answer with 4xx on purpose.
  expect(problems.filter((p) => !/status of 4\d\d/.test(p))).toEqual([]);
});

test("the landing page plays a round and moves on to the podium", async ({ browser }) => {
  const page = await visitor(browser, desk);
  const problems: string[] = [];
  watch(page, problems);
  await page.goto("/");
  const wall = page.locator("[aria-live=polite]");
  await page.getByRole("link", { name: "How it works" }).first().click();
  await expect(wall).not.toHaveAttribute("inert");
  await expect(wall).toContainText("Which of these is a berry?");
  await page.getByRole("button", { name: "Strawberry" }).press("Enter");
  await expect(wall).toContainText("You did not get it.");
  await page.evaluate(() => document.querySelector("main > section")!.scrollIntoView({ block: "end", behavior: "instant" }));
  await expect(wall).toContainText("winner");
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.getByLabel("Room code").fill("482 913");
  await page.getByRole("button", { name: "Join", exact: true }).click();
  await page.waitForURL("**/play/482913");
  expect(problems.filter((p) => !/status of 4\d\d/.test(p))).toEqual([]);
});

test("reduced motion gets a stage that stands still", async ({ browser }) => {
  const page = await visitor(browser, desk);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  // Without WebGL the flat cards stand in, and those never move.
  if (!(await hasWebGL(page))) return void (await expect(page.getByRole("img", { name: /crowd of quiz players/ })).toBeAttached());
  const stage = page.locator("canvas").first();
  await expect(stage).toBeVisible();
  await page.waitForTimeout(1500);
  const first = await stage.screenshot();
  await page.waitForTimeout(1200);
  expect((await stage.screenshot()).equals(first)).toBe(true);
});
