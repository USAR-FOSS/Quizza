import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { join, openRoom, phone, register, shot, visitor, watch } from "./helpers";

// The recipes in docs/guide.md, followed step by step.
const TRIVIA: [string, string[], number][] = [
  ["How many minutes are in three hours?", ["120", "150", "180", "200"], 2],
  ["Which of these is a prime number?", ["21", "27", "31", "39"], 2],
  ["What is the largest ocean?", ["Atlantic", "Pacific", "Indian", "Arctic"], 1],
  ["How many sides has a hexagon?", ["5", "6", "7", "8"], 1],
  ["Which gas do plants take in?", ["Oxygen", "Nitrogen", "Carbon dioxide", "Helium"], 2],
];

async function blankQuiz(page: Page, title: string, polling = false) {
  await page.goto("/create");
  // typed again until React has hydrated and sees it
  await expect(async () => {
    await page.getByLabel("Quiz title").fill("");
    await page.getByLabel("Quiz title").fill(title);
    await expect(page.getByRole("button", { name: "Start building" })).toBeEnabled({ timeout: 1000 });
  }).toPass();
  if (polling) await page.getByRole("checkbox", { name: /Audience poll/ }).check();
  await page.getByRole("button", { name: "Start building" }).click();
  await page.waitForURL("**/build/**");
  return page.url().split("/build/")[1].split(/[/?]/)[0];
}

/** Through the builder, as a host would type it. */
async function addQuestion(page: Page, number: number, type: string, prompt: string, options: string[] = [], correct?: number) {
  await page.getByRole("button", { name: "Add question" }).click();
  await page.getByRole("dialog").getByRole("button", { name: new RegExp(`^${type}`) }).click();
  await page.getByLabel(`Question ${number} prompt`).fill(prompt);
  for (const [i, label] of options.entries()) {
    const field = page.getByLabel(`Option ${i + 1} answer text`);
    if (!(await field.count())) await page.getByRole("button", { name: "Add option" }).click();
    await field.fill(label);
  }
  if (correct !== undefined) {
    const mark = page.getByRole("button", { name: new RegExp(`(Mark option ${correct + 1} as correct|Option ${correct + 1} marked as correct)`) });
    if ((await mark.getAttribute("aria-pressed")) !== "true") await mark.click();
    await expect(mark).toHaveAttribute("aria-pressed", "true");
  }
}

const saved = (page: Page) => expect(page.getByText("Saved", { exact: true })).toBeVisible();

async function settings(page: Page, choose: RegExp[]) {
  await page.getByRole("button", { name: "Quiz settings" }).click();
  for (const name of choose) await page.getByRole("dialog").getByRole("button", { name }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await saved(page);
}

test("trivia recipe: five questions built by hand, played by two", async ({ browser }) => {
  const host = await visitor(browser);
  const problems: string[] = [];
  watch(host, problems, "host");
  await register(host);
  const quizId = await blankQuiz(host, "Town Hall Trivia");
  for (const [i, [prompt, options, correct]] of TRIVIA.entries()) await addQuestion(host, i + 1, "Multiple choice", prompt, options, correct);
  await settings(host, [/^After each question/, /^After each live round/]);

  const code = await openRoom(host, quizId);
  const asha = await visitor(browser, phone);
  const ben = await visitor(browser, phone);
  watch(asha, problems, "Asha");
  watch(ben, problems, "Ben");
  await join(asha, code, "Asha");
  await join(ben, code, "Ben");
  await host.getByRole("button", { name: "Start quiz" }).click();
  for (const [i, [prompt, options, correct]] of TRIVIA.entries()) {
    await expect(asha.getByRole("heading", { name: prompt })).toBeVisible();
    await expect(host.getByText("Correct", { exact: true })).toHaveCount(0);
    for (const [player, pick] of [[asha, correct], [ben, (correct + 1) % 4]] as const) {
      await player.getByRole("button", { name: new RegExp(`${options[pick]}$`) }).click();
      await player.getByRole("button", { name: /Lock in my answer/ }).click();
      await expect(player.getByText("Locked in")).toBeVisible();
    }
    await host.getByRole("button", { name: "End timer now" }).click();
    await expect(asha.getByText("Got it")).toBeVisible();
    await expect(ben.getByText("Not this one")).toBeVisible();
    await host.getByRole("button", { name: i === 4 ? "Finish" : "Next question" }).click();
  }
  await expect(host.getByText("Asha takes it")).toBeVisible();
  await host.goto(`/results/${code}`);
  await expect(host.getByTitle(/scorecard/).first()).toContainText("Asha");
  await expect(host.getByTitle(/scorecard/)).toHaveCount(2);
  expect(problems).toEqual([]);
});

test("practice recipe: before the window, resumed inside it, closed after", async ({ browser }) => {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const host = await visitor(browser);
  const asha = await visitor(browser, phone);
  const problems: string[] = [];
  watch(host, problems, "host");
  watch(asha, problems, "Asha");
  await register(host);
  const quizId = await blankQuiz(host, "Weekly practice");
  for (const [i, [prompt, options, correct]] of TRIVIA.slice(0, 3).entries()) await addQuestion(host, i + 1, "Multiple choice", prompt, options, correct);
  await settings(host, [/^At the end/, /^Hidden/, /^One try per device/]);

  await host.goto(`/present/${quizId}`);
  await host.getByRole("button", { name: /^Scheduled/ }).click();
  const local = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  await host.getByLabel("Opens").fill(local(Date.now() + 5 * 60_000));
  await host.getByLabel("Closes").fill(local(Date.now() + 30 * 60_000));
  await host.getByRole("button", { name: "Schedule quiz" }).click();
  const open = host.getByRole("link", { name: "Open player" });
  await expect(open).toBeVisible();
  const code = (await open.getAttribute("href"))!.split("/play/")[1];
  const [{ id }] = await sql`select id from sessions where code = ${code} and status <> 'ended'`;

  await asha.goto(`/play/${code}`);
  await expect(asha.getByText(/^Opens /)).toBeVisible();
  await shot(asha, "practice-before-360");

  await sql`update sessions set opens_at = now() - interval '1 minute' where id = ${id}`;
  await asha.reload();
  await asha.getByPlaceholder("Your nickname").fill("Asha");
  await asha.getByRole("button", { name: "Get started" }).click();
  await asha.getByRole("button", { name: "Start", exact: true }).click();
  const answer = async (player: Page, n: number) => {
    const [prompt, options, correct] = TRIVIA[n];
    await expect(player.getByRole("heading", { name: prompt })).toBeVisible();
    await player.getByRole("button", { name: options[correct], exact: true }).click();
    await expect(player.getByText("Answer saved")).toBeVisible();
    await player.getByRole("button", { name: n === 2 ? "See results" : "Next question" }).click();
  };
  await answer(asha, 0);
  await answer(asha, 1);
  await asha.reload();
  const resume = asha.getByRole("button", { name: "Start", exact: true });
  if (await resume.waitFor({ timeout: 5000 }).then(() => true, () => false)) await resume.click();
  await answer(asha, 2);
  await expect(asha.getByText("All done")).toBeVisible();
  await expect(asha.getByText("placed")).toHaveCount(0);
  await shot(asha, "practice-done-360");

  const ben = await visitor(browser, phone);
  await ben.goto(`/play/${code}`);
  await ben.getByPlaceholder("Your nickname").fill("Ben");
  await ben.getByRole("button", { name: "Get started" }).click();
  await ben.getByRole("button", { name: "Start", exact: true }).click();
  await answer(ben, 0);

  await sql`update sessions set closes_at = now() - interval '1 second' where id = ${id}`;
  const late = await visitor(browser, phone);
  await late.goto(`/play/${code}`);
  await expect(late.getByText(/Closed |has ended/).first()).toBeVisible();
  await expect(late.getByRole("button", { name: "Get started" })).toHaveCount(0);
  await shot(late, "practice-closed-360");
  await host.goto(`/results/${id}`);
  await expect(host.getByText("2 participants")).toBeVisible();
  expect(problems.filter((p) => !/status of 4\d\d/.test(p))).toEqual([]);
  await sql.end();
});

test("workshop recipe: four formats, joined and answered with the keyboard", async ({ browser }) => {
  const host = await visitor(browser);
  const guest = await visitor(browser, phone);
  const problems: string[] = [];
  watch(host, problems, "host");
  watch(guest, problems, "guest");
  await register(host);
  const quizId = await blankQuiz(host, "Spreadsheet workshop", true);
  await addQuestion(host, 1, "Word cloud", "One word for how you use spreadsheets");
  await addQuestion(host, 2, "Poll", "Which would help most", ["Templates", "Formulas", "Charts", "Sharing"]);
  await addQuestion(host, 3, "Scale", "How confident are you now?");
  await addQuestion(host, 4, "Open text", "What will you try this week?");
  await saved(host);
  const code = await openRoom(host, quizId);

  /** Tab until the control has focus, as someone without a pointer would. */
  async function tabTo(name: RegExp) {
    for (let i = 0; i < 30; i++) {
      const label = await guest.evaluate(() => {
        const el = document.activeElement as HTMLInputElement | null;
        return el && el !== document.body ? (el.getAttribute("aria-label") ?? el.placeholder) || el.innerText : "";
      });
      if (name.test(label.trim())) return;
      await guest.keyboard.press("Tab");
    }
    throw new Error(`${name} is not reachable by keyboard`);
  }
  async function press(name: RegExp) {
    await expect(guest.getByRole("button", { name }).or(guest.getByPlaceholder(name)).first()).toBeEnabled();
    await tabTo(name);
    await guest.keyboard.press("Enter");
  }

  await guest.goto(`/play/${code}`);
  await expect(guest.getByPlaceholder("Your nickname")).toBeVisible();
  await tabTo(/^Your nickname/);
  await guest.keyboard.type("Ravi");
  await press(/Join the room/);
  await expect(guest.getByText("Waiting for host")).toBeVisible();
  await host.getByRole("button", { name: "Start quiz" }).click();

  const steps: [() => Promise<void>, RegExp | null][] = [
    [async () => { await tabTo(/word|answer/i); await guest.keyboard.type("budgets"); }, /budgets/],
    [() => press(/Formulas/), /Formulas/],
    [() => press(/^4$/), /4\.0/],
    [async () => { await tabTo(/word|answer/i); await guest.keyboard.type("pivot tables"); }, /pivot tables/],
  ];
  for (const [i, [answer, shown]] of steps.entries()) {
    await expect(host.getByText(`question ${i + 1} of 4`)).toBeVisible();
    await answer();
    await press(/Lock in my answer/);
    await expect(guest.getByText("Locked in")).toBeVisible();
    await host.getByRole("button", { name: "End timer now" }).click();
    if (shown) await expect(host.locator("main").getByText(shown).first()).toBeVisible();
    // Totals only: the wall never says who sent what.
    await shot(host, `workshop-${i + 1}-1440`);
    await host.getByRole("button", { name: i === 3 ? "Finish" : "Next question" }).click();
  }
  await expect(host.getByText("That is a wrap")).toBeVisible();
  await expect(host.getByTitle(/scorecard/)).toHaveCount(0);
  expect(problems).toEqual([]);
});
