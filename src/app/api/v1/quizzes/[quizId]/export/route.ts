import type { NextRequest } from "next/server";
import { handle, json } from "@/lib/api/http";
import { requireApiUser } from "@/lib/api-tokens";
import { exportOwnedQuiz } from "@/lib/quiz-import";

export const GET = handle<{ params: Promise<{ quizId: string }> }>(async (req: NextRequest, { params }) => {
  const owner = await requireApiUser(req, "quiz:read");
  const res = json(await exportOwnedQuiz(owner, (await params).quizId));
  res.headers.set("content-disposition", 'attachment; filename="quiz.quizza.json"');
  return res;
});
