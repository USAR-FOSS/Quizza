import { expect, test } from "@playwright/test";
import { both, importQuiz, register, visitor, watch } from "./helpers";

test("class: create, join, assign, play in your own time", async ({ browser }) => {
  const teacher = await visitor(browser);
  const learner = await visitor(browser);
  const problems: string[] = [];
  watch(teacher, problems, "teacher");
  watch(learner, problems, "learner");
  await register(teacher, "Teacher");
  await importQuiz(teacher);
  await teacher.goto("/classes");
  await teacher.getByLabel("Class name").fill("Chemistry 1");
  await teacher.getByRole("button", { name: "Create class" }).click();
  await teacher.getByRole("link", { name: "Chemistry 1" }).waitFor();
  const code = await teacher.locator("li code").first().innerText();

  await register(learner, "Meena");
  await learner.goto("/classes");
  await learner.getByLabel("Class code").fill(code);
  await learner.getByRole("button", { name: "Join class" }).click();
  await expect(learner.getByText("Chemistry 1")).toBeVisible();

  await teacher.getByRole("link", { name: "Chemistry 1" }).click();
  await teacher.getByLabel("Due").fill(new Date(Date.now() + 86_400_000).toISOString().slice(0, 16));
  await teacher.getByRole("button", { name: "Assign" }).click();
  await expect(teacher.getByText("Assigned.")).toBeVisible();
  await teacher.reload();
  await both(teacher, "class-detail");

  await learner.reload();
  await both(learner, "class-learner");
  await learner.getByRole("link", { name: "Open" }).click();
  await learner.waitForURL("**/play/**");
  await learner.waitForTimeout(1500);
  await both(learner, "scheduled-start");
  await learner.getByPlaceholder("Your nickname").fill("Meena");
  await learner.getByRole("button", { name: "Get started" }).click();
  await learner.getByRole("button", { name: "Start", exact: true }).click();
  await learner.getByRole("button", { name: /100 C/ }).click();
  await learner.waitForTimeout(800);
  await both(learner, "scheduled-question");
  expect(problems).toEqual([]);
});
