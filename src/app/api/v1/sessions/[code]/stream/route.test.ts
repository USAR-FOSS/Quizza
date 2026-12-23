import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";

const unsubscribe = vi.fn(async () => {});
let ready: (stop: () => Promise<void>) => void;
vi.mock("@/lib/realtime/bus", () => ({ subscribe: () => new Promise((done) => (ready = done)) }));
vi.mock("@/lib/sessions", () => ({
  resolveSession: async () => ({ id: "00000000-0000-4000-8000-000000000001", hostToken: "h", mode: "live" }),
  getParticipantByToken: async () => null,
}));
vi.mock("@/lib/realtime/snapshot", () => ({ buildSnapshots: async () => ({ host: {}, player: {} }) }));
vi.mock("@/lib/realtime/notifications", () => ({ scheduleRoster: vi.fn(), scheduleRosterBatch: vi.fn() }));

it("unsubscribes when the client leaves while the subscription is still connecting", async () => {
  const { GET } = await import("./route");
  const res = await GET(new NextRequest("http://q.test/s?host=h"), { params: Promise.resolve({ code: "1" }) });
  await res.body!.cancel();
  ready(unsubscribe);
  await vi.waitFor(() => expect(unsubscribe).toHaveBeenCalled());
});
