import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { options, questions, quizzes } from "@/lib/db/schema";
import { HttpError } from "@/lib/api/http";
import { OPTION_COLORS } from "@/lib/quiz-constants";
import { exportToPortableQuiz, validatePortableQuiz, type PortableQuiz } from "@/lib/portable-quiz";

/** Validate a portable document and write it as a new private draft, all or nothing. */
export async function importPortableQuiz(ownerId: string, raw: unknown): Promise<{ quizId: string }> {
  const check = validatePortableQuiz(raw);
  if (!check.valid) throw new HttpError(422, "invalid_quiz", "This file cannot be imported", check.errors.slice(0, 20));
  const { quiz } = raw as PortableQuiz;
  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(quizzes)
      .values({ ownerId, title: quiz.title, description: quiz.description ?? null, settings: quiz.settings ?? {} })
      .returning({ id: quizzes.id });
    const ordered = [...quiz.questions].sort((a, b) => a.position - b.position);
    for (const [position, q] of ordered.entries()) {
      const [row] = await tx
        .insert(questions)
        .values({
          quizId: created.id,
          position,
          type: q.type,
          prompt: q.prompt,
          mediaUrl: q.mediaUrl ?? null,
          timeLimitSec: q.timeLimitSec ?? 20,
          points: q.points ?? 100,
          settings: q.settings ?? {},
          explanation: q.explanation ?? null,
        })
        .returning({ id: questions.id });
      const list = [...(q.options ?? [])].sort((a, b) => a.position - b.position);
      if (list.length)
        await tx.insert(options).values(
          list.map((o, i) => ({
            questionId: row.id,
            position: i,
            label: o.label,
            isCorrect: o.isCorrect ?? false,
            color: o.color ?? OPTION_COLORS[i % OPTION_COLORS.length],
          })),
        );
    }
    return { quizId: created.id };
  });
}

/** Uploaded media is only portable when this instance has a public https origin. */
export async function exportOwnedQuiz(ownerId: string, quizId: string): Promise<PortableQuiz> {
  const quiz = /^[0-9a-f-]{36}$/i.test(quizId)
    ? await db.query.quizzes.findFirst({
        where: eq(quizzes.id, quizId),
        with: { questions: { orderBy: asc(questions.position), with: { options: { orderBy: asc(options.position) } } } },
      })
    : undefined;
  if (!quiz || quiz.ownerId !== ownerId) throw new HttpError(404, "quiz_not_found", "Quiz not found");
  const origin = process.env.APP_URL?.startsWith("https://") ? process.env.APP_URL.replace(/\/$/, "") : null;
  const media = (url: string | null | undefined) =>
    !url ? null : url.startsWith("https://") ? url : origin && url.startsWith("/") ? origin + url : null;
  const settings = { ...quiz.settings, coverImage: media(quiz.settings.coverImage), iconImage: media(quiz.settings.iconImage) };
  delete settings.maxParticipants;
  return exportToPortableQuiz(
    { title: quiz.title, description: quiz.description, settings },
    quiz.questions.map((q) => ({ ...q, mediaUrl: media(q.mediaUrl) })),
  );
}
