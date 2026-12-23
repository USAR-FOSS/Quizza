import { describe, expect, it } from "vitest";
import { acquireStreamLease } from "./stream-limit";

describe("acquireStreamLease", () => {
  it("caps one viewer, frees the slot on release, and leaves others alone", async () => {
    const leases = [];
    for (let i = 0; i < 6; i++) leases.push(await acquireStreamLease("s1", "a"));
    expect(leases.every(Boolean)).toBe(true);
    expect(await acquireStreamLease("s1", "a")).toBeNull();
    expect(await acquireStreamLease("s1", "b")).not.toBeNull();
    await leases[0]!.release();
    expect(await acquireStreamLease("s1", "a")).not.toBeNull();
  });
});
