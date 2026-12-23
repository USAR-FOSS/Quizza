import { describe, expect, it } from "vitest";
import { ROOMS } from "@/lib/rooms";

const luminance = (hex: string) =>
  [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe("room palettes", () => {
  it.each(Object.entries(ROOMS))("%s text passes WCAG AA", (_, room) => {
    for (const background of [room.ground, room.raised]) {
      expect(contrast(room.ink, background)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(room.soft, background)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(room.accent, background)).toBeGreaterThanOrEqual(3);
    }
    expect(contrast(room.accent, room.ground)).toBeGreaterThanOrEqual(4.5);
  });
});
