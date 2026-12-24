import { expect, test } from "@playwright/test";
import { both, importQuiz, register, visitor, watch } from "./helpers";

test("host pages: dashboard, import, builder, preview, settings", async ({ browser }) => {
  const page = await visitor(browser);
  const problems: string[] = [];
  watch(page, problems);
  await register(page);
  await both(page, "dashboard-empty");
  const quizId = await importQuiz(page);
  await expect(page.getByText("At sea level").first()).toBeVisible();
  await both(page, "builder");
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: /Water basics/ })).toBeVisible();
  await both(page, "dashboard");
  for (const [path, name] of [["/create", "create"], ["/create/generate", "generate"], [`/preview/${quizId}`, "preview"], [`/present/${quizId}`, "launch"], ["/account/integrations", "integrations"], ["/classes", "classes"]]) {
    await page.goto(path);
    await page.waitForTimeout(900);
    await both(page, name);
  }
  expect(problems).toEqual([]);
});

test("a host can delete their account", async ({ browser }) => {
  const page = await visitor(browser);
  await register(page);
  await page.goto("/account/integrations");
  const password = page.getByLabel("Password for this account");
  await password.fill("not the password");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByText("Wrong password.")).toBeVisible();
  await password.fill("correct horse battery");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await page.goto("/dashboard");
  await page.waitForURL("**/login**");
});

test("a host can create a quiz and open a room with the keyboard alone", async ({ browser, browserName }) => {
  test.skip(browserName === "webkit", "Safari only tabs to links when the system setting is on");
  const page = await visitor(browser);
  await register(page);
  const quizId = await importQuiz(page);

  /** Tabs until the control has focus, and checks that focus can be seen. */
  async function tabTo(name: RegExp) {
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press("Tab");
      const focused = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        const style = getComputedStyle(el);
        return { name: el.getAttribute("aria-label") ?? el.innerText, visible: style.outlineStyle !== "none" || style.boxShadow !== "none" };
      });
      if (name.test(focused.name.trim())) {
        expect(focused.visible, `focus ring on ${name}`).toBe(true);
        return;
      }
    }
    throw new Error(`${name} is not reachable by keyboard`);
  }

  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: /Water basics/ })).toBeVisible();
  await tabTo(/^Launch$/);
  await page.keyboard.press("Enter");
  await page.waitForURL(`**/present/${quizId}`);
  await expect(page.getByRole("button", { name: /^Live/ })).toBeVisible();
  await tabTo(/^Live/);
  await page.keyboard.press("Enter");
  await tabTo(/^Open live lobby$/);
  await page.keyboard.press("Enter");
  await page.waitForURL("**/host/**");
  await expect(page.getByRole("button", { name: "Start quiz" })).toBeVisible();
});
