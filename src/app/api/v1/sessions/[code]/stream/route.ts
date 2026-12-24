import type { NextRequest } from "next/server";
import { buildSnapshots } from "@/lib/realtime/snapshot";
import { sharedRead } from "@/lib/shared-read";
import { subscribe } from "@/lib/realtime/bus";
import { resolveSession, getParticipantByToken } from "@/lib/sessions";
import { onRedisSubscriberReconnect, usesRedisRealtime } from "@/lib/redis/client";
import { scheduleRoster, scheduleRosterBatch } from "@/lib/realtime/notifications";
import { refreshPresence } from "@/lib/realtime/presence";
import { flushRoster, queueRoster } from "@/lib/realtime/roster-batch";
import { playerFrame } from "@/lib/realtime/tailor";
import { acquireStreamLease } from "@/lib/realtime/stream-limit";
import { HttpError } from "@/lib/api/http";

type Ctx = { params: Promise<{ code: string }> };

// EventSource reconnects before the common Vercel five-minute function limit.
export const maxDuration = 300;

export async function GET(req: NextRequest, { params }: Ctx) {
  const { code } = await params;
  const url = new URL(req.url);
  const hostToken = url.searchParams.get("host");
  const playerToken = url.searchParams.get("player");

  const session = await resolveSession(code);
  if (!session) return new Response("Session not found", { status: 404 });

  let participant = null;
  try {
    participant = playerToken
      ? await getParticipantByToken(session.id, playerToken)
      : null;
  } catch (error) {
    if (error instanceof HttpError && error.status === 401)
      return new Response("Unauthorized", { status: 401 });
    throw error;
  }
  let role: "host" | "player";
  if (hostToken && hostToken === session.hostToken) {
    role = "host";
  } else if (participant) {
    role = "player";
  } else {
    return new Response("Unauthorized", { status: 401 });
  }
  const lease = await acquireStreamLease(session.id, role === "host" ? "host" : participant!.id);
  if (!lease)
    return new Response("Too many open connections", { status: 429, headers: { "retry-after": "10" } });
  if (role === "player" && session.mode === "live" && participant) {
    const presence = await refreshPresence(session.id, participant.id);
    scheduleRosterBatch(session.id, presence.expired, false);
    if (presence.joined || !usesRedisRealtime())
      scheduleRoster(session.id, participant.id, true);
  }

  const encoder = new TextEncoder();
  let unsubscribe: () => Promise<void> = async () => {};
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let lifetime: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  let detachAbort = () => {};
  let detachReconnect = () => {};
  const cleanup = () => {
    closed = true;
    if (heartbeat) clearInterval(heartbeat);
    if (lifetime) clearTimeout(lifetime);
    void unsubscribe().catch((error) =>
      console.error("[realtime] stream unsubscribe failed", error),
    );
    detachAbort();
    detachReconnect();
    void lease.release().catch(() => {});
  };

  const stream = new ReadableStream({
    async start(controller) {
      controller.enqueue(encoder.encode("retry: 1500\n\n"));
      const push = (bytes: Uint8Array) => {
        if (closed) return;
        try {
          controller.enqueue(bytes);
        } catch {
          cleanup();
        }
      };
      const write = (json: string) => push(encoder.encode(`data: ${json}\n\n`));

      const send = (obj: unknown) => write(JSON.stringify(obj));
      const sendState = (state: unknown) =>
        role === "player"
          ? write(playerFrame(state as Parameters<typeof playerFrame>[0], participant!.id))
          : send(state);

      let initializing = true;
      let newerState: unknown;
      let playerPhase: string | undefined;
      let latestTick: number | undefined;
      const pendingRoster: Array<{
        participant: unknown;
        joined: boolean;
        eventId: string;
      }> = [];
      const abort = () => {
        cleanup();
        try {
          controller.close();
        } catch {}
      };
      unsubscribe = await subscribe(session.id, role, (event, eventId) => {
        if (event.kind === "state") {
          flushRoster(session.id);
          const state = role === "host" ? event.host : event.player;
          playerPhase = state.phase;
          latestTick = undefined;
          if (initializing) newerState = state;
          else sendState(state);
        } else if (event.kind === "tick" && role === "host") {
          if (initializing) latestTick = event.answeredCount;
          else send({ tick: event.answeredCount, by: event.by });
        } else if (event.kind === "reaction") {
          if (role === "host" && !initializing) send({ reaction: event.reaction, by: event.by });
        } else if (event.kind === "participant_changed") {
          if (event.kicked && role === "player" && event.participant.participantId === participant!.id)
          {
            write(JSON.stringify({ kicked: true }));
            return abort();
          }
          if (!initializing && role === "player" && playerPhase !== "lobby") return;
          const rosterEvent = {
            participant: event.participant,
            joined: event.joined,
            eventId,
          };
          if (initializing) pendingRoster.push(rosterEvent);
          else queueRoster(session.id, eventId, () => ({ participantChanged: event.participant, joined: event.joined, eventId }), push);
        }
      });

      req.signal.addEventListener("abort", abort, { once: true });
      detachAbort = () => req.signal.removeEventListener("abort", abort);
      detachReconnect = onRedisSubscriberReconnect(abort);
      // A cancel during the subscribe above ran cleanup before there was anything to undo.
      if (closed || req.signal.aborted) {
        abort();
        return;
      }
      try {
        // A room arriving at once would otherwise rebuild the same state once per phone.
        const snap = await sharedRead(`snapshot:${session.id}`, () => buildSnapshots(session.id));
        if (closed) return;
        const firstState = (newerState ?? (role === "host" ? snap.host : snap.player)) as typeof snap.player;
        playerPhase = firstState.phase;
        sendState(firstState);
        if (latestTick !== undefined) send({ tick: latestTick });
        if (role === "host" || playerPhase === "lobby")
          for (const event of pendingRoster)
            send({
              participantChanged: event.participant,
              joined: event.joined,
              eventId: event.eventId,
            });
        initializing = false;
      } catch (err) {
        cleanup();
        controller.error(err);
        return;
      }

      let presenceUpdateRunning = false;
      heartbeat = setInterval(() => {
        void lease.refresh().catch(() => {});
        if (usesRedisRealtime() && session.mode === "live" && !presenceUpdateRunning) {
          presenceUpdateRunning = true;
          void refreshPresence(
            session.id,
            role === "player" && session.mode === "live" ? participant?.id : undefined,
          )
            .then((presence) => {
              scheduleRosterBatch(session.id, presence.expired, false);
              if (presence.joined && participant)
                scheduleRoster(session.id, participant.id, true);
            })
            .catch((error) => console.error("[realtime] presence heartbeat failed", error))
            .finally(() => {
              presenceUpdateRunning = false;
            });
        }
        try {
          controller.enqueue(encoder.encode(`: ping\n\n`));
        } catch {
          cleanup();
        }
      }, 25000);
      lifetime = setTimeout(() => {
        cleanup();
        try {
          controller.close();
        } catch {}
      }, 270_000);
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
