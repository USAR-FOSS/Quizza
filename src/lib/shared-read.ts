/**
 * A thousand phones ask for the same row in the same instant. Callers that arrive while a read
 * is running share the next one, so there are never more than two per key, and nobody gets
 * an answer older than their own question. Nothing is cached.
 */
const running = new Map<string, Promise<unknown>>();
const queued = new Map<string, Promise<unknown>>();

export function sharedRead<T>(key: string, read: () => Promise<T>): Promise<T> {
  const waiting = queued.get(key);
  if (waiting) return waiting as Promise<T>;
  const start = () => {
    const now = read().finally(() => running.delete(key));
    running.set(key, now);
    return now;
  };
  const current = running.get(key);
  if (!current) return start();
  const next = current
    .catch(() => {})
    .then(() => {
      queued.delete(key);
      return start();
    });
  queued.set(key, next);
  return next;
}
