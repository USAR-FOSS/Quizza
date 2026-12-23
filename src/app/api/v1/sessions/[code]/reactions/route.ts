import type { NextRequest } from "next/server";
import { z } from "zod";
import { handle, json, HttpError, readBoundedJson } from "@/lib/api/http";
import { resolveSession, getParticipantByToken } from "@/lib/sessions";
import { publish } from "@/lib/realtime/bus";
import { rateLimit } from "@/lib/rate-limit";
import { REACTIONS } from "@/lib/reactions";

type Ctx = { params: Promise<{ code: string }> };
const body = z.object({ reaction: z.enum(REACTIONS) });

/** A player reacts; only the host screen hears it. Nothing is stored. */
export const POST = handle<Ctx>(async (req: NextRequest, { params }) => {
  const token = req.headers.get("x-client-token");
  const parsed = body.safeParse(await readBoundedJson(req, 1024).catch(() => null));
  if (!parsed.success) throw new HttpError(422, "invalid_reaction", "Pick one of the listed reactions");
  const { code } = await params;
  const session = await resolveSession(code);
  if (!session || session.mode !== "live") throw new HttpError(404, "session_not_found", "Live room not found");
  const participant = token && (await getParticipantByToken(session.id, token));
  if (!participant) throw new HttpError(401, "invalid_token", "Join this room first");
  if (!(await rateLimit(`react:${participant.id}`, 10, 60_000)).ok)
    throw new HttpError(429, "rate_limited", "Give the room a moment");
  await publish(session.id, { kind: "reaction", by: participant.id, reaction: parsed.data.reaction });
  return json({ ok: true });
});
