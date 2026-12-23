import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";

const unsubscribe = vi.fn(async () => {});
let ready: (stop: () => Promise<void>) => void;
let emit: (event: unknown) => void;
vi.mock("@/lib/realtime/bus", () => ({
  subscribe: (_session: string, _role: string, handler: typeof emit) => {
    emit = handler;
    return new Promise((done) => (ready = done));
  },
}));
vi.mock("@/lib/realtime/presence", () => ({ refreshPresence: async () => ({ joined: false, expired: [] }) }));
vi.mock("@/lib/sessions", () => ({
  resolveSession: async () => ({ id: "00000000-0000-4000-8000-000000000001", hostToken: "h", mode: "live" }),
  getParticipantByToken: async () => ({ id: "p1" }),
}));
vi.mock("@/lib/realtime/snapshot", () => ({ buildSnapshots: async () => ({ host: {}, player: { leaderboard: [] } }) }));
vi.mock("@/lib/realtime/notifications", () => ({ scheduleRoster: vi.fn(), scheduleRosterBatch: vi.fn() }));

it("unsubscribes when the client leaves while the subscription is still connecting", async () => {
  const { GET } = await import("./route");
  const res = await GET(new NextRequest("http://q.test/s?host=h"), { params: Promise.resolve({ code: "1" }) });
  await res.body!.cancel();
  ready(unsubscribe);
  await vi.waitFor(() => expect(unsubscribe).toHaveBeenCalled());
});

it("closes the stream of the player the host removes, and only theirs", async () => {
  const { GET } = await import("./route");
  const res = await GET(new NextRequest("http://q.test/s?player=t"), { params: Promise.resolve({ code: "1" }) });
  const stop = vi.fn(async () => {});
  ready(stop);
  await new Promise((done) => setTimeout(done, 20));
  const kick = (participantId: string) =>
    emit({ kind: "participant_changed", participant: { participantId }, joined: false, kicked: true });
  kick("someone-else");
  expect(stop).not.toHaveBeenCalled();
  kick("p1");
  expect(stop).toHaveBeenCalled();
  // text() resolves only if the stream was closed
  expect(await res.text()).toContain('data: {"kicked":true}');
});
