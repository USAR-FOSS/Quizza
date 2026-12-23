import { expect, type Browser, type Page } from "@playwright/test";

export const SHOTS = process.env.SHOTS_DIR ?? "test-results/shots";
export const phone = { width: 360, height: 760 };
export const desk = { width: 1440, height: 900 };

/** One screenshot per screen (from Chromium only), and no screen may scroll sideways. */
export async function shot(page: Page, name: string) {
  // A picture of a spinner proves nothing.
  await expect(page.locator(".skeleton").or(page.getByText("Loading", { exact: true }))).toHaveCount(0);
  if (page.context().browser()?.browserType().name() === "chromium")
    await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `${name} scrolls sideways`).toBeLessThanOrEqual(0);
}

export async function both(page: Page, name: string) {
  await page.setViewportSize(phone);
  await shot(page, `${name}-360`);
  await page.setViewportSize(desk);
  await shot(page, `${name}-1440`);
}

// Not faults: without WebGL the flat stage shows, and Firefox and WebKit report requests
// that leaving a page cut off.
const EXPECTED = /WebGL|Navigated away from page|Error in input stream|Importing a module script failed|due to access control checks|^(TypeError: )?Load failed$/;

export function watch(page: Page, problems: string[], who = "page") {
  const note = (text: string) => EXPECTED.test(text) || problems.push(`${who}: ${text}`);
  page.on("pageerror", (e) => note(e.message));
  page.on("console", async (m) => {
    if (m.type() !== "error") return;
    // Firefox prints a logged Error as "JSHandle@object", which says nothing.
    const said = await Promise.all(m.args().map((arg) => arg.evaluate((v) => (v instanceof Error ? `${v.name}: ${v.message}` : String(v))).catch(() => "")));
    note(m.text().includes("JSHandle@") && said.some(Boolean) ? said.join(" ") : m.text());
  });
}

/** A browser of its own, with its own address so sign-up rate limits do not add up across specs. */
export async function visitor(browser: Browser, viewport = desk) {
  const octet = () => 1 + Math.floor(Math.random() * 250);
  const context = await browser.newContext({ viewport, extraHTTPHeaders: { "x-forwarded-for": `10.${octet()}.${octet()}.${octet()}` } });
  return context.newPage();
}

export async function register(page: Page, name = "Host") {
  await page.goto("/login");
  await page.getByRole("button", { name: "Create account" }).first().click();
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email address").fill(`${name.toLowerCase()}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.org`);
  await page.getByLabel("Password").fill("correct horse battery");
  await page.locator("form button[type=submit]").click();
  await page.waitForURL("**/dashboard");
}

export const WATER = [
  ["At sea level, water boils at what temperature?", ["100 C", "90 C", "80 C", "120 C"]],
  ["Water freezes at what temperature?", ["0 C", "4 C", "-10 C", "10 C"]],
  ["Which has two hydrogen atoms and one oxygen atom?", ["Water", "Salt", "Sand", "Iron"]],
] as const;

/** Through the same import box a host uses. */
export async function importQuiz(page: Page, title = "Water basics", custom?: object[]) {
  const file = {
    schemaVersion: "1.0.0",
    exportedAt: new Date().toISOString(),
    quiz: {
    title,
    questions: custom ?? WATER.map(([prompt, options], position) => ({
      position,
      type: "multiple_choice",
      prompt,
      options: options.map((label, i) => ({ position: i, label, isCorrect: i === 0 })),
    })),
    },
  };
  await page.goto("/dashboard");
  const commit = page.getByRole("button", { name: "Import as a new draft" });
  // The file box is in the server HTML before React listens to it, so try until it answers.
  await expect(async () => {
    await page.getByLabel("Import a quiz file").setInputFiles({ name: "q.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(file)) });
    await expect(commit).toBeVisible({ timeout: 2000 });
  }).toPass();
  await page.getByRole("button", { name: "Import as a new draft" }).click();
  await page.waitForURL("**/build/**");
  return page.url().split("/build/")[1].split(/[/?]/)[0];
}

export async function openRoom(page: Page, quizId: string) {
  await page.goto(`/present/${quizId}`);
  await page.getByRole("button", { name: /^Live/ }).click();
  await page.getByRole("button", { name: "Open live lobby" }).click();
  await page.waitForURL("**/host/**");
  return page.url().split("/host/")[1].split(/[/?]/)[0];
}

export async function join(page: Page, code: string, name: string) {
  await page.goto(`/play/${code}`);
  await page.getByPlaceholder("Your nickname").fill(name);
  await page.getByRole("button", { name: "Join the room" }).click();
  await expect(page.getByText("Waiting for host")).toBeVisible();
}

/** A player with no browser, for filling a room. */
export async function apiJoin(page: Page, code: string, nickname: string, n: number) {
  const res = await page.request.post(`/api/v1/sessions/${code}/participants`, {
    data: { nickname },
    headers: { "x-forwarded-for": `10.200.${n >> 8}.${n & 255}`, cookie: "" },
  });
  expect(res.status()).toBe(201);
  return (await res.json()) as { id: string; clientToken: string };
}

export const hasWebGL = (page: Page) => page.evaluate(() => Boolean(document.createElement("canvas").getContext("webgl2")));
