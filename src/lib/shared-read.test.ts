import { describe, expect, it } from "vitest";
import { sharedRead } from "@/lib/shared-read";

describe("sharedRead", () => {
  it("runs at most two reads for a crowd, and late callers get the later one", async () => {
    let reads = 0;
    let release!: () => void;
    const gate = new Promise<void>((done) => (release = done));
    const read = async () => {
      const n = ++reads;
      await gate;
      return n;
    };
    const first = sharedRead("k", read);
    const crowd = Array.from({ length: 50 }, () => sharedRead("k", read));
    release();
    expect(await first).toBe(1);
    expect(new Set(await Promise.all(crowd))).toEqual(new Set([2]));
    expect(reads).toBe(2);
    expect(await sharedRead("k", read)).toBe(3);
  });

  it("does not stick after a failure", async () => {
    await expect(sharedRead("bad", () => Promise.reject(new Error("x")))).rejects.toThrow("x");
    await expect(sharedRead("bad", async () => 1)).resolves.toBe(1);
  });
});
