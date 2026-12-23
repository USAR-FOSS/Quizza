import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = process.env.SHOTS_DIR ?? "test-results/shots";
async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `${name} scrolls sideways`).toBeLessThanOrEqual(0);
}
const phone = { width: 360, height: 760 };
const desk = { width: 1440, height: 900 };

/** Stands in for a model provider, speaking the OpenAI chat completions shape. */
function mockModel() {
  const question = (prompt: string, options: string[]) => ({
    type: "multiple_choice", prompt, options, correctIndex: 0, explanation: "Stated in the notes.",
    source: "Water boils at 100 degrees Celsius at sea level.",
  });
  const quiz = {
    title: "Water basics",
    questions: [
      question("At sea level, water boils at what temperature?", ["100 C", "90 C", "80 C", "120 C"]),
      question("Water freezes at what temperature?", ["0 C", "4 C", "-10 C", "10 C"]),
      question("Which has two hydrogen atoms and one oxygen atom?", ["Water", "Salt", "Sand", "Iron"]),
    ],
  };
  return createServer((_req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(quiz) } }] }));
  });
}

async function join(page: Page, code: string, name: string) {
  await page.setViewportSize(phone);
  await page.goto(`/play/${code}`);
  await page.getByPlaceholder("Your nickname").fill(name);
  await page.getByRole("button", { name: "Join the room" }).click();
  await expect(page.getByText("Waiting for host")).toBeVisible();
}

test("host drafts a quiz with a model and runs a live room with two phones", async ({ browser, page }) => {
  const model = mockModel();
  await new Promise<void>((done) => model.listen(0, "127.0.0.1", done));
  const problems: string[] = [];
  const watch = (p: Page, who: string) => {
    p.on("pageerror", (e) => problems.push(`${who}: ${e.message}`));
    p.on("console", (m) => m.type() === "error" && problems.push(`${who}: ${m.text()}`));
  };
  watch(page, "host");

  await page.setViewportSize(desk);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "The whole room plays" })).toBeVisible();
  await page.waitForTimeout(6500);
  await shot(page, "landing-1440");
  await page.setViewportSize(phone);
  await shot(page, "landing-360");
  await page.setViewportSize(desk);

  await page.goto("/login");
  await page.getByRole("button", { name: "Create account" }).first().click();
  await page.getByLabel("Email address").fill(`host${Date.now()}@example.org`);
  await page.getByLabel("Password").fill("correct horse battery");
  await shot(page, "login-1440");
  await page.locator("form button[type=submit]").click();
  await page.waitForURL("**/dashboard");
  await shot(page, "dashboard-empty-1440");

  await page.goto("/create");
  await expect(page.getByLabel("Quiz title")).toBeVisible();
  await shot(page, "create-1440");
  await page.goto("/create/generate");
  await page.getByLabel("Provider").selectOption("compatible");
  await page.getByLabel("Model").fill("mock");
  await page.getByLabel("Server address").fill(`http://127.0.0.1:${(model.address() as AddressInfo).port}/v1`);
  await page.getByRole("button", { name: "Save provider" }).click();
  await page.getByLabel("Or paste your notes").fill("Water boils at 100 degrees Celsius at sea level.");
  await page.getByLabel("Questions").fill("3");
  await shot(page, "generate-1440");
  await page.getByRole("button", { name: "Make a draft" }).click();
  await page.waitForURL("**/build/**");
  await expect(page.getByText("At sea level, water boils").first()).toBeVisible();
  await shot(page, "builder-1440");
  await page.setViewportSize(phone);
  await shot(page, "builder-360");
  await page.setViewportSize(desk);
  await page.goto("/dashboard");
  await expect(page.getByText("Water basics").first()).toBeVisible();
  await shot(page, "dashboard-1440");
  await page.goBack();

  const quizId = page.url().split("/build/")[1].split(/[/?]/)[0];
  await page.goto(`/present/${quizId}`);
  await page.getByRole("button", { name: /^Live/ }).click();
  await page.getByRole("button", { name: "Open live lobby" }).click();
  await page.waitForURL("**/host/**");
  const code = page.url().split("/host/")[1].split(/[/?]/)[0];

  const phones = [];
  for (const name of ["Asha", "Ravi"]) {
    const context = await browser.newContext();
    const p = await context.newPage();
    watch(p, name);
    await join(p, code, name);
    phones.push(p);
  }
  await expect(page.getByText("2 players joined")).toBeVisible();
  await page.waitForTimeout(2500);
  await shot(page, "lobby-host-1440");
  await shot(phones[0], "lobby-phone-360");

  await page.getByRole("button", { name: "Start quiz" }).click();
  for (const p of phones) await expect(p.getByRole("button", { name: /Lock in my answer/ })).toBeVisible();
  await page.waitForTimeout(1500);
  await shot(page, "question-host-1440");
  await shot(phones[0], "question-phone-360");
  await phones[0].getByRole("button", { name: /100 C/ }).click();
  await phones[0].getByRole("button", { name: /Lock in my answer/ }).click();
  await phones[1].getByRole("button", { name: /90 C/ }).click();
  await phones[1].getByRole("button", { name: /Lock in my answer/ }).click();
  await shot(phones[1], "locked-phone-360");

  await page.getByRole("button", { name: "End timer now" }).click();
  await expect(phones[0].getByText("Got it")).toBeVisible();
  await expect(phones[1].getByText("Not this one")).toBeVisible();
  await page.waitForTimeout(3500);
  await shot(page, "reveal-host-1440");
  await shot(phones[0], "reveal-right-360");
  await shot(phones[1], "reveal-wrong-360");

  for (const label of ["Next question", "Next question"]) {
    await page.getByRole("button", { name: label }).click();
    await page.getByRole("button", { name: "End timer now" }).click();
  }
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByText("Asha takes it")).toBeVisible();
  await page.waitForTimeout(3000);
  await shot(page, "podium-host-1440");
  await shot(phones[0], "podium-phone-360");

  await page.goto(`/results/${code}`);
  await expect(page.getByText("Water freezes").first()).toBeVisible();
  await shot(page, "results-1440");

  for (const path of ["/demo", "/classes", "/account/integrations", "/account/forgot", "/docs"]) {
    await page.goto(path);
    await page.waitForTimeout(800);
    await shot(page, `page${path.replaceAll("/", "-")}-1440`);
  }

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.waitForTimeout(1500);
  await expect(page.locator("canvas")).toHaveCount(0);

  model.close();
  expect(problems).toEqual([]);
});
