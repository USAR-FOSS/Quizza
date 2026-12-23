import { expect, it, vi } from "vitest";

vi.mock("@/lib/realtime/reveal", () => ({ revealDueQuestion: vi.fn() }));

it("refuses an oversized body before trying to verify it", async () => {
  const { POST } = await import("./route");
  const res = await POST(new Request("http://q.test/", {
    method: "POST", headers: { "Upstash-Signature": "x" }, body: "a".repeat(5000),
  }));
  expect(res.status).toBe(400);
});
