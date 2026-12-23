import { randomUUID } from "node:crypto";
import { getRedisPublisher, usesRedisRealtime } from "@/lib/redis/client";

/** A lease outlives two missed 25 s heartbeats, so a crashed instance frees its slots. */
const LEASE_MS = 60_000;
/** Per session: well above the 1,000 player target. Per viewer: a few tabs and reconnect overlap. */
const perSession = () => Number(process.env.MAX_STREAMS_PER_SESSION) || 5_000;
const PER_VIEWER = 6;

const local = ((globalThis as { _quizzaStreams?: Map<string, Map<string, number>> })._quizzaStreams ??= new Map());

const ACQUIRE = `
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1])
redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', ARGV[1])
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[4]) then return 0 end
if redis.call('ZCARD', KEYS[2]) >= tonumber(ARGV[5]) then return 0 end
for i = 1, 2 do
  redis.call('ZADD', KEYS[i], ARGV[2], ARGV[3])
  redis.call('PEXPIRE', KEYS[i], ARGV[6])
end
return 1`;

export type StreamLease = { refresh(): Promise<void>; release(): Promise<void> };

/** Reserve one SSE slot, or null when the session or viewer already holds too many. */
export async function acquireStreamLease(sessionId: string, viewer: string): Promise<StreamLease | null> {
  const id = randomUUID();
  const keys = [`quizza:v1:streams:{${sessionId}}`, `quizza:v1:streams:{${sessionId}}:${viewer}`];
  const limits = [perSession(), PER_VIEWER];

  if (usesRedisRealtime()) {
    const redis = await getRedisPublisher();
    const now = Date.now();
    const ok = await redis.sendCommand([
      "EVAL", ACQUIRE, "2", ...keys,
      String(now), String(now + LEASE_MS), id, String(limits[0]), String(limits[1]), String(LEASE_MS),
    ]);
    if (Number(ok) !== 1) return null;
    return {
      async refresh() {
        for (const key of keys) {
          await redis.sendCommand(["ZADD", key, String(Date.now() + LEASE_MS), id]);
          await redis.sendCommand(["PEXPIRE", key, String(LEASE_MS)]);
        }
      },
      async release() {
        for (const key of keys) await redis.sendCommand(["ZREM", key, id]);
      },
    };
  }

  const now = Date.now();
  const sets = keys.map((key) => {
    const set = local.get(key) ?? new Map<string, number>();
    for (const [member, expires] of set) if (expires <= now) set.delete(member);
    local.set(key, set);
    return set;
  });
  if (sets.some((set, i) => set.size >= limits[i])) return null;
  for (const set of sets) set.set(id, now + LEASE_MS);
  return {
    async refresh() {
      for (const set of sets) set.set(id, Date.now() + LEASE_MS);
    },
    async release() {
      sets.forEach((set, i) => {
        set.delete(id);
        if (!set.size) local.delete(keys[i]);
      });
    },
  };
}
