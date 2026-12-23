"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Subscribes to an SSE endpoint and returns the latest decoded message.
 * A `{ tick: n }` message is merged into the current snapshot as answeredCount,
 * so the host sees live answer counts without a full state rebuild.
 */
export function useEventStream<T>(url: string | null): {
  data: T | null;
  connection: "connecting" | "connected" | "reconnecting";
  /** The host removed this player; the stream is over. */
  kicked: boolean;
} {
  const [kicked, setKicked] = useState(false);
  const [data, setData] = useState<T | null>(null);
  const [connection, setConnection] = useState<
    "connecting" | "connected" | "reconnecting"
  >("connecting");
  const seenEvents = useRef<Set<string>>(new Set());
  const departedParticipants = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!url) return;
    seenEvents.current.clear();
    departedParticipants.current.clear();
    const es = new EventSource(url);
    es.onopen = () => setConnection("connected");
    es.onerror = () => setConnection("reconnecting");
    es.onmessage = (e) => {
      try {
        const parsed = JSON.parse(e.data);
        if (parsed && typeof parsed === "object" && "kicked" in parsed) {
          es.close();
          setKicked(true);
        } else if (parsed && typeof parsed === "object" && "tick" in parsed) {
          setData((prev) =>
            {
            if (!prev) return prev;
            const ids = (prev as { answeredIds?: string[] }).answeredIds ?? [];
            return { ...prev, answeredCount: parsed.tick, ...(parsed.by && { answeredIds: [...ids, parsed.by] }) } as T;
          },
          );
        } else if (parsed && typeof parsed === "object" && "reaction" in parsed) {
          setData((prev) =>
            prev
              ? ({
                  ...prev,
                  reactions: { ...(prev as { reactions?: object }).reactions, [parsed.by]: { text: parsed.reaction, at: Date.now() } },
                } as T)
              : prev,
          );
        } else if (
          parsed &&
          typeof parsed === "object" &&
          "participantChanged" in parsed
        ) {
          const eventId =
            typeof parsed.eventId === "string" ? parsed.eventId : null;
          if (eventId && seenEvents.current.has(eventId)) return;
          if (eventId) {
            seenEvents.current.add(eventId);
            if (seenEvents.current.size > 100) {
              const first = seenEvents.current.values().next().value;
              if (first) seenEvents.current.delete(first);
            }
          }
          const participant = parsed.participantChanged;
          if (!participant || typeof participant.participantId !== "string") return;
          const joined = parsed.joined === true;
          if (joined) departedParticipants.current.delete(participant.participantId);
          else departedParticipants.current.add(participant.participantId);
          setData((prev) => {
            if (
              !prev ||
              !participant ||
              typeof participant.participantId !== "string"
            )
              return prev;
            const current = prev as T & {
              participantCount?: number;
              phase?: string;
              onlineParticipants?: Array<{ participantId: string }>;
              leaderboard?: Array<{ participantId: string }>;
            };
            const roster = current.onlineParticipants ?? current.leaderboard ?? [];
            const exists = roster.some(
              (entry) => entry.participantId === participant.participantId,
            );
            const nextRoster = joined
              ? [
                  ...roster.filter(
                    (entry) => entry.participantId !== participant.participantId,
                  ),
                  participant,
                ]
              : roster.filter(
                  (entry) => entry.participantId !== participant.participantId,
                );
            return {
              ...current,
              participantCount: current.phase === "lobby"
                ? joined && !exists
                  ? (current.participantCount ?? 0) + 1
                  : !joined && exists
                    ? Math.max(0, (current.participantCount ?? 1) - 1)
                    : current.participantCount
                : current.participantCount,
              onlineParticipants: nextRoster,
              ...(current.phase === "lobby" ? { leaderboard: nextRoster } : {}),
            } as T;
          });
        } else {
          if (parsed && typeof parsed.serverNow === "number")
            parsed.clockOffsetMs = parsed.serverNow - Date.now();
          if (parsed && Array.isArray(parsed.onlineParticipants)) {
            const before = parsed.onlineParticipants as Array<{ participantId: string }>;
            parsed.onlineParticipants = before.filter(
              (entry) => !departedParticipants.current.has(entry.participantId),
            );
            if (parsed.phase === "lobby" && Array.isArray(parsed.leaderboard)) {
              const roster = parsed.leaderboard as Array<{ participantId: string }>;
              const removedCount = roster.filter((entry) =>
                departedParticipants.current.has(entry.participantId),
              ).length;
              parsed.leaderboard = roster.filter(
                (entry) => !departedParticipants.current.has(entry.participantId),
              );
              if (typeof parsed.participantCount === "number")
                parsed.participantCount = Math.max(0, parsed.participantCount - removedCount);
            }
          }
          setData(parsed as T);
        }
      } catch {
        // ignore malformed frames / heartbeats
      }
    };
    return () => es.close();
  }, [url]);

  return { data, connection, kicked };
}
