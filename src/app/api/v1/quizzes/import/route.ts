import type { NextRequest } from "next/server";
import { handle, json, readBoundedJson, enforceRateLimit, HttpError } from "@/lib/api/http";
import { requireApiUser } from "@/lib/api-tokens";
import { validatePortableQuiz } from "@/lib/portable-quiz";
import { importPortableQuiz } from "@/lib/quiz-import";

/** `?preview=1` validates and summarizes without writing anything. */
export const POST = handle(async (req: NextRequest) => {
  await enforceRateLimit(req, "quiz_import", 30, 60_000);
  const owner = await requireApiUser(req, "quiz:write");
  const body = await readBoundedJson(req, 1_000_000);
  if (req.nextUrl.searchParams.get("preview")) {
    const result = validatePortableQuiz(body);
    if (!result.valid) throw new HttpError(422, "invalid_quiz", "This file cannot be imported", result.errors.slice(0, 20));
    return json(result);
  }
  return json(await importPortableQuiz(owner, body), 201);
});
