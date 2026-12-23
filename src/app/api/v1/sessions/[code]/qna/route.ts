import type { NextRequest } from "next/server";
import { z } from "zod";
import { handle, json, parseBody, bearerToken, enforceRateLimit } from "@/lib/api/http";
import { askAudienceQuestion, listAudienceQuestions, moderateQuestion, toggleVote } from "@/lib/qna";

type Ctx = { params: Promise<{ code: string }> };
const viewer = (req: NextRequest) => ({ hostToken: bearerToken(req), clientToken: req.headers.get("x-client-token") });

const Action = z.union([
  z.object({ ask: z.string().trim().min(3).max(200) }),
  z.object({ vote: z.string().uuid() }),
  z.object({ moderate: z.string().uuid(), status: z.enum(["pending", "approved", "answered", "hidden"]) }),
]);

export const GET = handle<Ctx>(async (req, { params }) => {
  // A whole hall can sit behind one address and poll every few seconds.
  await enforceRateLimit(req, "qna_read", 30_000, 60_000);
  return json({ questions: await listAudienceQuestions((await params).code, viewer(req)) });
});

export const POST = handle<Ctx>(async (req, { params }) => {
  await enforceRateLimit(req, "qna_write", 3_000, 60_000);
  const { code } = await params;
  const body = await parseBody(req, Action);
  if ("ask" in body) await askAudienceQuestion(code, viewer(req), body.ask);
  else if ("vote" in body) await toggleVote(code, viewer(req), body.vote);
  else await moderateQuestion(code, viewer(req), body.moderate, body.status);
  return json({ ok: true });
});
