import { describe, expect, it } from "vitest";
import { layout, type Player } from "@/lib/stage-layout";

const people = (n: number): Player[] => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, color: "#ffffff" }));
const width = (l: ReturnType<typeof layout>) => l.box.maxX - l.box.minX;
const inside = (l: ReturnType<typeof layout>) =>
  l.actors.every((a) => a.x >= l.box.minX && a.x <= l.box.maxX && a.z >= l.box.minZ && a.z <= l.box.maxZ && a.y <= l.box.maxY);

describe("stage layout", () => {
  it.each([1, 2, 30, 1000])("frames a crowd of %i", (n) => {
    const l = layout({ mode: "crowd", players: people(n) });
    expect(l.actors).toHaveLength(n);
    expect(inside(l)).toBe(true);
    // wider than tall, so it fills a projector
    expect(width(l)).toBeGreaterThan(l.box.maxY - l.box.minY);
  });

  it("keeps a small room close up and a big room wide", () => {
    expect(width(layout({ mode: "crowd", players: people(2) }))).toBeLessThan(6);
    expect(width(layout({ mode: "crowd", players: people(1000) }))).toBeGreaterThan(30);
  });

  it("puts each player on the platform they picked and the rest in front", () => {
    const players = people(5).map((p, i) => ({ ...p, pad: i < 3 ? 0 : i === 3 ? 1 : null }));
    const l = layout({ mode: "bins", players, pads: [{ label: "A", color: "#f00" }, { label: "B", color: "#0f0" }], correct: 0 });
    expect(l.actors.filter((a) => a.pad === 0)).toHaveLength(3);
    const rest = l.actors.find((a) => a.id === "p4")!;
    expect(rest.z).toBeGreaterThan(Math.max(...l.actors.filter((a) => a.pad === 0).map((a) => a.z)));
    expect(rest.y).toBe(0);
    expect(inside(l)).toBe(true);
  });

  it("centres the podium with two players and puts the winner highest", () => {
    const l = layout({ mode: "podium", top: people(2), rest: [] });
    expect(l.pads[0].x).toBeCloseTo(-l.pads[1].x);
    expect(l.actors.find((a) => a.id === "p0")!.y).toBeGreaterThan(l.actors.find((a) => a.id === "p1")!.y);
  });

  it("handles a round nobody answered", () => {
    expect(layout({ mode: "bins", players: [], pads: [{ label: "A", color: "#000" }], correct: null }).actors).toEqual([]);
  });
});
