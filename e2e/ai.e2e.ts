import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";
import { register, visitor, watch, WATER } from "./helpers";

const NOTE = "Water boils at 100 degrees Celsius at sea level.";

/** Stands in for a model provider, speaking the OpenAI chat completions shape. */
function mockModel(seen: string[]) {
  const quiz = {
    title: "Water basics",
    questions: WATER.map(([prompt, options]) => ({ type: "multiple_choice", prompt, options, correctIndex: 0, explanation: "Stated in the notes.", source: NOTE })),
  };
  return createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      seen.push(body);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(quiz) } }] }));
    });
  });
}

test("drafts from pasted notes and from an uploaded PDF", async ({ browser, browserName }) => {
  const page = await visitor(browser);
  const problems: string[] = [];
  const seen: string[] = [];
  watch(page, problems);
  const model = mockModel(seen);
  await new Promise<void>((done) => model.listen(0, "127.0.0.1", done));
  await register(page);
  await page.goto("/create/generate");
  await page.getByLabel("Provider").selectOption("compatible");
  await page.getByLabel("Model").fill("mock");
  await page.getByLabel("Server address").fill(`http://127.0.0.1:${(model.address() as AddressInfo).port}/v1`);
  await page.getByRole("button", { name: "Save provider" }).click();

  await page.getByLabel("Or paste your notes").fill(NOTE);
  await page.getByLabel("Questions").fill("3");
  await page.getByRole("button", { name: "Make a draft" }).click();
  await page.waitForURL("**/build/**");
  await expect(page.getByText("At sea level, water boils").first()).toBeVisible();

  // A real PDF, written by a real PDF producer.
  await page.goto("/create/generate");
  await page.getByLabel(/upload a PDF/).setInputFiles({ name: "notes.pdf", mimeType: "application/pdf", buffer: readFileSync("e2e/fixtures/notes.pdf") });
  await page.getByLabel("Questions").fill("3");
  await page.getByRole("button", { name: "Make a draft" }).click();
  await page.waitForURL("**/build/**");
  expect(seen.at(-1), `${browserName}: PDF text reached the model`).toContain("mitochondria");

  await page.goto("/create/generate");
  await page.getByLabel(/upload a PDF/).setInputFiles({ name: "x.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a pdf") });
  await page.getByRole("button", { name: "Make a draft" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "That file is not a PDF." })).toBeVisible();

  model.close();
  expect(problems).toEqual([]);
});
