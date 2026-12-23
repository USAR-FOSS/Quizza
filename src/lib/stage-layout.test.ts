import { describe, expect, it } from "vitest";
import { FLOOR, layout } from "@/lib/stage-layout";

const inside = (l: ReturnType<typeof layout>) =>
  l.spots.every((s) => Math.abs(s.x) <= FLOOR.width / 2 + l.size && s.y <= FLOOR.height + l.size);

describe("stage layout", () => {
  it.each([1, 40, 1000])("keeps %i players on the floor", (n) => {
    const l = layout({ mode: "crowd", colors: Array(n).fill("#ffffff"), answered: 0 });
    expect(l.spots).toHaveLength(n);
    expect(inside(l)).toBe(true);
  });

  it("stacks one block per answer and fits a landslide under the ceiling", () => {
    const l = layout({ mode: "bins", colors: [], bins: [{ count: 990, color: "#ff0000" }, { count: 10, color: "#00ff00" }], correct: 0 });
    expect(l.spots).toHaveLength(1000);
    expect(l.spots.filter((s) => s.bin === 1)).toHaveLength(10);
    expect(inside(l)).toBe(true);
  });

  it("handles a round nobody answered", () => {
    expect(layout({ mode: "bins", colors: [], bins: [{ count: 0, color: "#000000" }], correct: null }).spots).toEqual([]);
  });
});
