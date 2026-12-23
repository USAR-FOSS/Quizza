import { expect, test } from "@playwright/test";
import { desk, importQuiz, join, openRoom, phone, register, shot, visitor, watch } from "./helpers";

test("a live room with two phones, reactions and a question", async ({ browser }) => {
  const page = await visitor(browser);
  const problems: string[] = [];
  watch(page, problems, "host");
  await register(page);
  const code = await openRoom(page, await importQuiz(page));
  await expect(page.getByText("The stage is yours")).toBeVisible();
  await shot(page, "lobby-empty-1440");

  const phones = [];
  for (const name of ["Asha", "Ravi"]) {
    const p = await visitor(browser, phone);
    watch(p, problems, name);
    await join(p, code, name);
    phones.push(p);
  }
  const [asha, ravi] = phones;
  await expect(page.getByText("2 players joined")).toBeVisible();
  await page.waitForTimeout(2000);
  await shot(page, "lobby-host-1440");
  await shot(asha, "lobby-phone-360");

  await asha.getByRole("button", { name: "Wow" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Asha: Wow" })).toBeVisible();
  await page.waitForTimeout(400);
  await shot(page, "reaction-host-1440");

  await page.getByRole("button", { name: "Start quiz" }).click();
  for (const p of phones) await expect(p.getByRole("button", { name: /Lock in my answer/ })).toBeVisible();
  await asha.getByText("Questions from the room").click();
  await asha.getByRole("textbox").last().fill("Does altitude change it?");
  await asha.getByRole("textbox").last().press("Enter");
  await page.waitForTimeout(1200);
  await shot(asha, "question-phone-360");
  await asha.getByRole("button", { name: /100 C/ }).click();
  await asha.getByRole("button", { name: /Lock in my answer/ }).click();
  await shot(asha, "locked-phone-360");
  // A phone that drops and comes back keeps its seat, its question and its answer.
  await asha.reload();
  await expect(asha.getByText("Locked in")).toBeVisible();
  await ravi.reload();
  await expect(ravi.getByRole("button", { name: /Lock in my answer/ })).toBeVisible();
  await ravi.getByRole("button", { name: /90 C/ }).click();
  await shot(page, "question-host-1440");
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(ravi.getByText("Paused", { exact: true })).toBeVisible();
  await expect(ravi.getByRole("button", { name: /Lock in my answer/ })).toBeDisabled();
  await shot(page, "paused-host-1440");
  await page.getByRole("button", { name: "Resume" }).click();
  await expect(ravi.getByRole("button", { name: /Lock in my answer/ })).toBeEnabled();
  await ravi.getByRole("button", { name: /Lock in my answer/ }).click();

  await page.getByRole("button", { name: "End timer now" }).click();
  await page.waitForTimeout(1100);
  await shot(page, "drumroll-host-1440");
  await expect(asha.getByText("Got it")).toBeVisible();
  await expect(ravi.getByText("Not this one")).toBeVisible();
  await page.waitForTimeout(1000);
  await shot(page, "reveal-host-1440");
  await shot(asha, "reveal-right-360");
  await shot(ravi, "reveal-wrong-360");
  await page.getByText("Questions from the room").click();
  await shot(page, "qna-host-1440");

  for (let i = 0; i < 2; i++) {
    await page.getByRole("button", { name: "Next question" }).click();
    await page.getByRole("button", { name: "End timer now" }).click();
  }
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByText("Asha takes it")).toBeVisible();
  await page.waitForTimeout(3500);
  await shot(page, "podium-host-1440");
  await shot(asha, "podium-phone-360");

  await page.goto(`/results/${code}`);
  await expect(page.getByText("Water freezes").first()).toBeVisible();
  await page.setViewportSize(phone);
  await shot(page, "results-360");
  await page.setViewportSize(desk);
  await shot(page, "results-1440");
  expect(problems).toEqual([]);
});
