import { describe, expect, it } from "vitest";
import { qrPath } from "./qr";

describe("qrPath", () => {
  it("draws a finder pattern inside the quiet zone", () => {
    const { path, size } = qrPath("https://quizza.example/play/428193");
    expect(size).toBeGreaterThanOrEqual(29);
    expect(path.startsWith("M4 4h1v1h-1z")).toBe(true);
  });
});
