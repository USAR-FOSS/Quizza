import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";

vi.mock("@/lib/sessions", () => ({ getResults: async () => ({}), getParticipantReview: async () => ({}) }));

it("lets a room of 1,000 behind one address read results and reviews, then limits", async () => {
  const results = await import("./route");
  const review = await import("../participants/[participantId]/review/route");
  for (const GET of [results.GET, review.GET]) {
    const call = async () =>
      (await GET(new NextRequest("http://q.test/r"), { params: Promise.resolve({ code: "1", participantId: "p" }) })).status;
    for (let i = 0; i < 6000; i++) if ((await call()) !== 200) throw new Error(`limited after ${i}`);
    expect(await call()).toBe(429);
  }
});
