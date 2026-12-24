/**
 * Every arrival goes to every phone in the lobby. Sent one by one, 1,000 arrivals are a million socket writes,
 * and the first question waits behind them. Arrivals within a quarter second share one write, encoded once.
 */
const WINDOW_MS = 250;

type Batch = { seen: Set<string>; frames: string[]; sinks: Set<(bytes: Uint8Array) => void>; timer: ReturnType<typeof setTimeout> };
const batches = new Map<string, Batch>();
const encoder = new TextEncoder();

/** Each stream passes its own `sink`, the same function every time. */
export function queueRoster(sessionId: string, eventId: string, frame: () => unknown, sink: (bytes: Uint8Array) => void) {
  let batch = batches.get(sessionId);
  if (!batch) {
    batch = { seen: new Set(), frames: [], sinks: new Set(), timer: setTimeout(() => flushRoster(sessionId), WINDOW_MS) };
    batches.set(sessionId, batch);
  }
  batch.sinks.add(sink);
  if (batch.seen.has(eventId)) return;
  batch.seen.add(eventId);
  batch.frames.push(`data: ${JSON.stringify(frame())}\n\n`);
}

/** Call before sending a newer state, so an older arrival never lands after it. */
export function flushRoster(sessionId: string) {
  const batch = batches.get(sessionId);
  if (!batch) return;
  clearTimeout(batch.timer);
  batches.delete(sessionId);
  const bytes = encoder.encode(batch.frames.join(""));
  for (const sink of batch.sinks) sink(bytes);
}
