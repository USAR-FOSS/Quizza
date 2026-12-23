import { expect, test, type Page } from "@playwright/test";
import { apiJoin, desk, importQuiz, join, openRoom, phone, register, shot, visitor, watch } from "./helpers";

async function picture(page: Page, width: number, height: number) {
  const url = await page.evaluate(([w, h]) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#c33";
    context.fillRect(0, 0, w / 2, h);
    return canvas.toDataURL("image/png");
  }, [width, height]);
  return { name: `${width}x${height}.png`, mimeType: "image/png", buffer: Buffer.from(url.split(",")[1], "base64") };
}

test("image crop: keyboard, reset, cancel, both shapes, small screen", async ({ browser }) => {
  const page = await visitor(browser);
  const problems: string[] = [];
  watch(page, problems);
  await register(page);
  await importQuiz(page);
  await page.getByText("Add a picture, video, or audio clip").click();
  const file = page.getByLabel("Upload picture or audio");
  const crop = page.getByRole("dialog", { name: "Crop and adjust image" });
  const media = page.getByRole("img", { name: "Question illustration" });
  const zoom = crop.getByRole("slider", { name: "Zoom" });
  const size = () => crop.locator("canvas").evaluate((c: HTMLCanvasElement) => [c.width, c.height]);

  for (const close of ["Cancel", "Escape"]) {
    await file.setInputFiles(await picture(page, 1200, 600));
    await expect(crop).toBeVisible();
    if (close === "Cancel") await crop.getByRole("button", { name: "Cancel" }).click();
    else await page.keyboard.press("Escape");
    await expect(crop).toBeHidden();
    await expect(media).toHaveCount(0);
  }

  await page.setViewportSize({ width: 360, height: 640 });
  await file.setInputFiles(await picture(page, 600, 1200));
  await expect.poll(size).toEqual([480, 270]);
  await zoom.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(zoom).toHaveValue("1.2");
  await crop.getByRole("button", { name: "Original" }).press("Enter");
  await expect.poll(size).toEqual([480, 960]);
  await crop.getByRole("button", { name: "Reset" }).press("Enter");
  await expect(zoom).toHaveValue("1");
  await expect.poll(size).toEqual([480, 270]);
  await crop.getByRole("button", { name: "Original" }).click();
  await shot(page, "crop-360");
  await crop.getByRole("button", { name: /Apply crop/ }).click();
  const cover = media.first();
  await expect(cover).toBeVisible();
  await expect.poll(() => cover.evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight])).toEqual([480, 960]);
  expect(await cover.getAttribute("src")).toMatch(/\.webp$/);

  await page.setViewportSize(desk);
  await file.setInputFiles(await picture(page, 1200, 600));
  await crop.getByRole("button", { name: /Apply crop/ }).click();
  await expect.poll(() => cover.evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight])).toEqual([480, 270]);
  expect(problems).toEqual([]);
});

const LONG = "Pneumonoultramicroscopicsilicovolcanoconiosis".repeat(2).slice(0, 80);

test("results: pages, a participant's scorecard, long words, ties and an unanswered question", async ({ browser }) => {
  const host = await visitor(browser);
  const player = await visitor(browser, phone);
  const problems: string[] = [];
  watch(host, problems, "host");
  await register(host);
  const code = await openRoom(host, await importQuiz(host, "Long words", [
    { position: 0, type: "multiple_choice", prompt: LONG, options: [{ position: 0, label: LONG, isCorrect: true }, { position: 1, label: "No", isCorrect: false }] },
    { position: 1, type: "open_text", prompt: "Nobody answers this", options: [] },
  ]));
  await join(player, code, "Asha");
  const other = await visitor(browser, phone);
  await join(other, code, "Ravi");
  for (let i = 0; i < 28; i++) await apiJoin(host, code, `Player${String(i).padStart(2, "0")}`, i);
  await host.getByRole("button", { name: "Start quiz" }).click();
  await player.getByRole("button", { name: LONG }).click();
  await player.getByRole("button", { name: /Lock in my answer/ }).click();
  await expect(player.getByText("Locked in")).toBeVisible();
  // one vote each way: a tie
  await other.getByRole("button", { name: /\bNo$/ }).click();
  await other.getByRole("button", { name: /Lock in my answer/ }).click();
  await expect(other.getByText("Locked in")).toBeVisible();
  await host.getByRole("button", { name: "End timer now" }).click();
  await host.getByRole("button", { name: "Next question" }).click();
  await host.getByRole("button", { name: "End timer now" }).click();
  await host.getByRole("button", { name: "Finish" }).click();
  await expect(host.getByText("Asha takes it")).toBeVisible();

  await host.goto(`/results/${code}`);
  const pages = host.getByRole("navigation", { name: "Leaderboard pages" });
  await expect(pages.getByRole("status")).toHaveText("Page 1 of 2");
  const rows = host.getByTitle(/scorecard/);
  await expect(rows).toHaveCount(25);
  await pages.getByRole("button", { name: "Next" }).press("Enter");
  await expect(rows).toHaveCount(5);
  await expect(rows.last()).toContainText("30");
  await pages.getByRole("button", { name: "Previous" }).click();

  await rows.first().press("Enter");
  const card = host.getByRole("dialog", { name: "Asha’s Scorecard" });
  await expect(card.getByText(LONG).first()).toBeVisible();
  await expect(card.getByText("No response")).toBeVisible();
  await host.setViewportSize(phone);
  await shot(host, "scorecard-360");
  expect(await card.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
  await host.keyboard.press("Escape");

  // Tied options: the counts are words on screen and in the table.
  await host.getByText("Show as a table").first().click();
  const table = host.getByRole("table", { name: `Responses to ${LONG}` });
  await expect(table.getByRole("row", { name: new RegExp(`${LONG} \\(correct\\) 1`) })).toBeVisible();
  await expect(table.getByRole("row", { name: "No 1" })).toBeVisible();
  await expect(host.getByRole("heading", { name: /Nobody answers this/ })).toBeVisible();
  await expect(host.getByText("0 responses")).toBeVisible();
  await shot(host, "results-long-360");
  expect(problems).toEqual([]);
});

test("projector view hides moderation and takes the keyboard", async ({ browser }) => {
  const host = await visitor(browser, { width: 1920, height: 1080 });
  const player = await visitor(browser, phone);
  const problems: string[] = [];
  watch(host, problems, "host");
  await register(host);
  const code = await openRoom(host, await importQuiz(host));
  await join(player, code, "Asha");
  await expect(host.getByText("1 player joined")).toBeVisible();
  const view = host.getByRole("button", { name: "Projector view" });
  await view.press("Enter");
  await expect(view).toHaveAttribute("aria-pressed", "true");
  await expect(host.getByText("Questions from the room")).toHaveCount(0);
  await shot(host, "projector-lobby-1920");
  await host.keyboard.press("PageDown");
  await expect(host.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect(host.getByText("Correct", { exact: true })).toHaveCount(0);
  await host.keyboard.press("p");
  await expect(host.getByRole("button", { name: "Resume" })).toBeEnabled();
  await host.keyboard.press("p");
  await expect(host.getByRole("button", { name: "Pause" })).toBeVisible();
  await shot(host, "projector-question-1920");
  await host.keyboard.press("PageDown");
  await expect(host.getByRole("button", { name: "Next question" })).toBeVisible();
  await expect(host.getByRole("button", { name: /^Remove / })).toHaveCount(0);
  await host.keyboard.press("Escape");
  await expect(view).toHaveAttribute("aria-pressed", "false");

  // A small projector, on a browser that refuses full screen: the view still works. Chromium also
  // cannot resize a full screen window.
  await host.evaluate(async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    document.documentElement.requestFullscreen = () => Promise.reject(new Error("refused"));
  });
  await host.setViewportSize({ width: 1024, height: 576 });
  await view.press("Enter");
  await expect(view).toHaveAttribute("aria-pressed", "true");
  await shot(host, "projector-reveal-1024");
  await host.keyboard.press("Escape");
  await expect(view).toHaveAttribute("aria-pressed", "false");
  await expect(host.getByText("Questions from the room")).toBeVisible();
  await expect(host.locator("[aria-label='Remove Asha']")).toHaveCount(1);
  expect(problems).toEqual([]);
});

test("sign-in errors are announced once, from one alert", async ({ browser }) => {
  const page = await visitor(browser);
  await page.goto("/login");
  const alert = page.locator("#auth-error-region");
  await expect(alert).toHaveRole("alert");
  await expect(alert).toHaveText("");
  await page.getByLabel("Email address").fill("nobody@example.org");
  await page.getByLabel("Password").fill("not the password");
  await page.locator("form button[type=submit]").click();
  await expect(alert).toHaveText(/\S/);
  const message = await alert.innerText();
  await expect(alert).toMatchAriaSnapshot(`- alert: ${JSON.stringify(message)}`);
  await expect(page.getByText(message)).toHaveCount(1);
  // A failed registration goes through the same region.
  await register(page, "Taken");
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByRole("button", { name: "Create account" }).first().click();
  await page.getByLabel("Name").fill("x");
  await page.getByLabel("Email address").fill("nobody@example.org");
  await page.getByLabel("Password").fill("short");
  await page.locator("form").evaluate((f: HTMLFormElement) => (f.noValidate = true));
  await page.locator("form button[type=submit]").click();
  await expect(alert).toHaveText(/\S/);
});

for (const mode of ["report-only", "enforced"]) {
  test(`content security policy (${mode}): pages, upload, media, docs and sign-in stay inside it`, async ({ browser }) => {
    const page = await visitor(browser);
    const violations: string[] = [];
    await page.exposeFunction("violated", (v: string) => violations.push(v));
    await page.addInitScript(() =>
      document.addEventListener("securitypolicyviolation", (e) => (window as unknown as { violated: (v: string) => void }).violated(`${location.pathname} ${e.violatedDirective} ${e.blockedURI}`)));
    if (mode === "report-only")
      await page.route("http://localhost:3100/**", async (route) => {
        if (route.request().resourceType() !== "document") return route.fallback();
        const response = await route.fetch({ maxRedirects: 0 });
        // a redirect has no page for the policy to apply to
        if (response.status() >= 300) return route.continue();
        const headers = response.headers();
        headers["content-security-policy-report-only"] = headers["content-security-policy"];
        delete headers["content-security-policy"];
        await route.fulfill({ response, headers });
      });
    await page.route("https://example.org/**", (route) => route.fulfill({ contentType: "image/svg+xml", body: "<svg xmlns='http://www.w3.org/2000/svg' width='8' height='8'/>" }));
    await register(page);
    const quizId = await importQuiz(page, "Media", [
      { position: 0, type: "multiple_choice", prompt: "Which picture?", mediaUrl: "https://example.org/a.svg", options: [{ position: 0, label: "This", isCorrect: true }, { position: 1, label: "That", isCorrect: false }] },
    ]);
    await page.getByRole("button", { name: /Quiz appearance/ }).click();
    await page.getByLabel("Upload cover").setInputFiles(await picture(page, 640, 360));
    await expect(page.getByRole("dialog").getByRole("img", { name: "Question illustration" })).toBeVisible();
    for (const path of ["/", "/dashboard", `/preview/${quizId}`, "/docs"]) {
      await page.goto(path);
      await page.waitForTimeout(1500);
    }
    await page.context().clearCookies();
    await page.goto("/login");
    const provider = page.waitForRequest(/^http:\/\/localhost:3199\/auth/);
    await page.getByRole("link", { name: /FOSSClub/ }).click();
    await provider;
    expect(violations).toEqual([]);
  });
}

test("the three fonts are served from here and used", async ({ browser }) => {
  const page = await visitor(browser);
  await register(page);
  const code = await openRoom(page, await importQuiz(page));
  await page.goto(`/results/${code}`);
  await expect(page.getByRole("heading", { name: "Results" })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => page.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded" && !f.family.includes("Fallback")).map((f) => f.family.replaceAll('"', "")).sort()))
    .toEqual(["body", "mono", "poster"]);
  const urls = await page.evaluate(() => [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules])
    .filter((rule) => rule instanceof CSSFontFaceRule)
    .flatMap((rule) => [...rule.cssText.matchAll(/url\("?([^")]+\.woff2)/g)].map((m) => new URL(m[1], rule.parentStyleSheet!.href ?? location.href).href)));
  expect(urls.length).toBe(3);
  const sizes = await Promise.all(urls.map(async (url) => {
    expect(url).toMatch(/^http:\/\/localhost:3100\//);
    return (await (await page.request.get(url)).body()).length;
  }));
  expect(sizes.sort((a, b) => a - b)).toEqual([23128, 29400, 77836]);
  const family = (selector: string) => page.locator(selector).first().evaluate((e) => getComputedStyle(e).fontFamily);
  expect(await family("body")).toMatch(/^"?body/);
  expect(await family("h1")).toMatch(/^"?poster/);
});
