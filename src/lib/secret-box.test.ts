import { describe, expect, it } from "vitest";
import { seal, unseal } from "./secret-box";

describe("secret box", () => {
  it("round-trips, hides the value, and rejects other purposes and tampering", () => {
    const box = seal("sk-test-123", "ai");
    expect(box).not.toContain("sk-test");
    expect(unseal(box, "ai")).toBe("sk-test-123");
    expect(unseal(box, "webhook")).toBeNull();
    expect(unseal(`${box.slice(0, -2)}AA`, "ai")).toBeNull();
  });
});
