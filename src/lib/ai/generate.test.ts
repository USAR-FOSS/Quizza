import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { generateQuiz } from "@/lib/ai/generate";
import { AiError, buildRequest, readReply, type AiConfig } from "@/lib/ai/providers";
import { validatePortableQuiz } from "@/lib/portable-quiz";

let server: Server;
let base = "";
let next: { status: number; body: unknown } = { status: 200, body: {} };
let seen = { auth: "", body: "" };

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      seen = { auth: req.headers.authorization ?? "", body };
      res.writeHead(next.status, { "content-type": "application/json" }).end(JSON.stringify(next.body));
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
});
afterAll(() => void server.close());
afterEach(() => vi.unstubAllEnvs());

const config = (): AiConfig => ({ provider: "compatible", model: "m", apiKey: "sk-secret", baseUrl: base });
const input = { topic: "Water", source: "Water boils at 100 degrees\nCelsius at sea level.", count: 3, difficulty: "easy" as const };
const q = (over: object) => ({
  type: "multiple_choice", prompt: "Boiling point?", options: ["100", "90", "80"], correctIndex: 0,
  explanation: "At sea level.", source: "Water boils at 100 degrees Celsius at sea level.", ...over,
});
const reply = (questions: unknown[]) => ({
  status: 200,
  body: { choices: [{ finish_reason: "stop", message: { content: "```json\n" + JSON.stringify({ title: "Water", questions }) + "\n```" } }] },
});

describe("quiz generation", () => {
  it("returns an importable draft, keeps real passages and drops invented or broken ones", async () => {
    vi.stubEnv("AI_ALLOW_PRIVATE_URLS", "true");
    next = reply([q({}), q({ prompt: "Made up?", source: "Water boils at 50 degrees." }), q({ correctIndex: 9 })]);
    const { quiz, dropped } = await generateQuiz(config(), input);
    expect(dropped).toBe(1);
    expect(validatePortableQuiz(quiz).errors).toEqual([]);
    const [real, invented] = quiz.quiz.questions;
    expect(real.explanation).toContain('From the source: "Water boils');
    expect(invented.explanation).toBe("At sea level.");
    expect(real.options.find((o) => o.isCorrect)?.label).toBe("100");
    expect(seen.auth).toBe("Bearer sk-secret");
  });

  it("does not leak the key from a provider error", async () => {
    vi.stubEnv("AI_ALLOW_PRIVATE_URLS", "true");
    next = { status: 401, body: { error: { message: "bad key sk-secret" } } };
    await expect(generateQuiz(config(), input)).rejects.toThrow("bad key [key]");
  });

  it("refuses private addresses unless the operator allows them", async () => {
    await expect(generateQuiz(config(), input)).rejects.toThrow("not allowed");
  });

  it("builds each provider's request with the key only in a header", () => {
    for (const provider of ["anthropic", "openai", "google", "openrouter"] as const) {
      const request = buildRequest({ provider, model: "claude-opus-5-6", apiKey: "sk-secret" }, "s", "p", {});
      expect(request.url).toMatch(/^https:\/\//);
      expect(request.url + JSON.stringify(request.body)).not.toContain("sk-secret");
      expect(JSON.stringify(request.headers)).toContain("sk-secret");
    }
  });

  it("reads each reply shape and reports stops", () => {
    expect(readReply("anthropic", { stop_reason: "end_turn", content: [{ type: "thinking" }, { type: "text", text: "{}" }] })).toBe("{}");
    expect(readReply("google", { candidates: [{ finishReason: "STOP", content: { parts: [{ text: "{}" }] } }] })).toBe("{}");
    expect(() => readReply("anthropic", { stop_reason: "refusal", content: [] })).toThrow(AiError);
    expect(() => readReply("openai", { choices: [{ finish_reason: "length", message: { content: "{" } }] })).toThrow("cut off");
  });
});
