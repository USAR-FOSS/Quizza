import { describe, expect, it } from "vitest";
import { formatScheduledTimestamp } from "./format-time";

describe("formatScheduledTimestamp", () => {
  it("formats ISO string with date, time, and timezone offset or abbreviation", () => {
    const formatted = formatScheduledTimestamp("2026-11-16T12:00:00Z");
    expect(formatted).toBeTruthy();
    expect(formatted).toMatch(/2026/);
    expect(formatted).toMatch(/[A-Za-z]/);
  });

  it("handles Date objects correctly", () => {
    const d = new Date(2026, 10, 16, 14, 30);
    const formatted = formatScheduledTimestamp(d);
    expect(formatted).toContain("2026");
  });

  it("names the reader's zone on both sides of a clock change, in two zones", () => {
    const zone = process.env.TZ;
    const show = (tz: string, iso: string) => {
      process.env.TZ = tz;
      return formatScheduledTimestamp(iso);
    };
    try {
      // London puts the clocks forward at 01:00 UTC on 29 March 2026 and back on 25 October.
      expect(show("Europe/London", "2026-03-29T00:59:00Z")).toMatch(/12:59.AM GMT$/);
      expect(show("Europe/London", "2026-03-29T01:00:00Z")).toMatch(/2:00.AM GMT\+1$/);
      expect(show("Europe/London", "2026-10-25T00:30:00Z")).toMatch(/1:30.AM GMT\+1$/);
      expect(show("Europe/London", "2026-10-25T01:30:00Z")).toMatch(/1:30.AM GMT$/);
      expect(show("Asia/Kolkata", "2026-03-29T01:00:00Z")).toMatch(/6:30.AM GMT\+5:30$/);
    } finally {
      process.env.TZ = zone;
    }
  });

  it("returns empty string for invalid dates", () => {
    expect(formatScheduledTimestamp("invalid-date")).toBe("");
  });
});
