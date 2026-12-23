import { describe, expect, it } from "vitest";
import { playerFrame } from "@/lib/realtime/tailor";

const state = {
  phase: "reveal",
  leaderboard: Array.from({ length: 50 }, (_, i) => ({ participantId: `p${i}`, rank: i + 1 })),
};
const board = (id: string) => (JSON.parse(playerFrame(state, id)) as typeof state).leaderboard;

describe("playerFrame", () => {
  it("sends the top ten and the viewer's own row", () => {
    expect(board("p40")).toHaveLength(11);
    expect(board("p40").at(-1)).toEqual({ participantId: "p40", rank: 41 });
    expect(board("p3")).toHaveLength(10);
    expect(board("unknown")).toHaveLength(10);
  });

  it("keeps the rest of the state", () => {
    expect((JSON.parse(playerFrame(state, "p1")) as { phase: string }).phase).toBe("reveal");
    expect(JSON.parse(playerFrame({ leaderboard: [] }, "p1"))).toEqual({ leaderboard: [] });
  });
});
