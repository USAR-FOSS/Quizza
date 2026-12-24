import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushRoster, queueRoster } from "./roster-batch";

const text = (sink: ReturnType<typeof vi.fn>) => sink.mock.calls.map(([bytes]) => new TextDecoder().decode(bytes as Uint8Array));

describe("roster batches", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("gives every stream each arrival once, in order, in one write", () => {
    const a = vi.fn(), b = vi.fn(), elsewhere = vi.fn();
    for (const id of ["1", "2"]) for (const sink of [a, b]) queueRoster("room", id, () => ({ id }), sink);
    queueRoster("other", "3", () => ({ id: "3" }), elsewhere);
    expect(a).not.toHaveBeenCalled();
    vi.advanceTimersByTime(250);
    expect(text(a)).toEqual(['data: {"id":"1"}\n\ndata: {"id":"2"}\n\n']);
    expect(text(b)).toEqual(text(a));
    expect(text(elsewhere)).toEqual(['data: {"id":"3"}\n\n']);
  });

  it("sends what is waiting before a newer state, and not again", () => {
    const sink = vi.fn();
    queueRoster("room", "1", () => ({ id: "1" }), sink);
    flushRoster("room");
    expect(sink).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    flushRoster("room");
    expect(sink).toHaveBeenCalledTimes(1);
  });
});
