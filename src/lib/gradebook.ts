import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { classes, enrollments, participants, questions, quizzes, sessions, users, answers } from "@/lib/db/schema";
import { csvField } from "@/lib/csv";
import type { QuestionSettings, QuizSnapshot } from "@/lib/db/schema-types";
import { HttpError } from "@/lib/api/http";

export async function requireClass(ownerId: string, classId: string) {
  const [row] = /^[0-9a-f-]{36}$/i.test(classId)
    ? await db.select().from(classes).where(and(eq(classes.id, classId), eq(classes.ownerId, ownerId)))
    : [];
  if (!row) throw new HttpError(404, "class_not_found", "Class not found");
  return row;
}

type Asked = { position: number; type: string; prompt: string; points: number; settings: QuestionSettings };

/** What a session actually asked: its snapshot, or the quiz for sessions older than snapshots. */
export async function askedQuestions(session: { quizId: string; quizSnapshot: QuizSnapshot | null }): Promise<Map<string, Asked>> {
  const list: (Asked & { id: string })[] = session.quizSnapshot?.questions
    ?? (await db.select().from(questions).where(eq(questions.quizId, session.quizId)));
  return new Map(list.map((q) => [q.id, q]));
}

/**
 * One row per enrolled learner, one score column per assignment, oldest first. Emails only when
 * asked for. Columns and cell states are described in docs/classes.md.
 */
export async function gradebookCsv(ownerId: string, classId: string, withEmails: boolean): Promise<string> {
  await requireClass(ownerId, classId);
  const [learners, work] = await Promise.all([
    db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(enrollments)
      .innerJoin(users, eq(users.id, enrollments.userId))
      .where(eq(enrollments.classId, classId))
      .orderBy(asc(users.name), asc(users.id)),
    db
      .select({ id: sessions.id, quizId: sessions.quizId, quizSnapshot: sessions.quizSnapshot, title: quizzes.title, createdAt: sessions.createdAt })
      .from(sessions)
      .innerJoin(quizzes, eq(quizzes.id, sessions.quizId))
      .where(eq(sessions.classId, classId))
      .orderBy(asc(sessions.createdAt), asc(sessions.id)),
  ]);
  const ids = work.map((w) => w.id);
  const attempts = ids.length
    ? await db.select().from(participants).where(inArray(participants.sessionId, ids))
    : [];
  const given = ids.length
    ? await db
        .select({ participantId: answers.participantId, questionId: answers.questionId, late: answers.late, gradedAt: answers.gradedAt })
        .from(answers)
        .where(inArray(answers.sessionId, ids))
    : [];
  const byAttempt = Map.groupBy(given, (a) => a.participantId);
  const asked = new Map(await Promise.all(work.map(async (w) => [w.id, await askedQuestions(w)] as const)));
  const byKey = new Map(attempts.map((a) => [`${a.sessionId}:${a.userId}`, a]));

  const header = ["learner_id", "learner", ...(withEmails ? ["email"] : []),
    ...work.map((w) => `${w.title} (${w.createdAt.toISOString().slice(0, 10)}) [${w.id}]`)];
  const rows = learners.map((l, i) => [
    l.id,
    l.name?.trim() || `Learner ${i + 1}`,
    ...(withEmails ? [l.email ?? ""] : []),
    ...work.map((w) => {
      const attempt = byKey.get(`${w.id}:${l.id}`);
      if (!attempt) return "";
      const answered = byAttempt.get(attempt.id) ?? [];
      const questionsAsked = asked.get(w.id)!;
      const states = [
        answered.length < questionsAsked.size && "incomplete",
        answered.some((a) => !a.gradedAt && questionsAsked.get(a.questionId)?.type === "open_text"
          && !questionsAsked.get(a.questionId)?.settings.accepted?.length) && "ungraded",
        answered.some((a) => a.late) && "late",
      ].filter(Boolean);
      return states.length ? `${attempt.score} (${states.join(", ")})` : String(attempt.score);
    }),
  ]);
  return [header, ...rows].map((r) => r.map(csvField).join(",")).join("\n");
}

/** Open-text answers of one session, for the quiz owner to mark. */
export async function openTextAnswers(ownerId: string, sessionId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return [];
  const [session] = await db
    .select({ quizId: sessions.quizId, quizSnapshot: sessions.quizSnapshot })
    .from(sessions)
    .innerJoin(quizzes, eq(quizzes.id, sessions.quizId))
    .where(and(eq(sessions.id, sessionId), eq(quizzes.ownerId, ownerId)));
  if (!session) return [];
  const asked = await askedQuestions(session);
  const rows = await db
    .select({
      answerId: answers.id,
      questionId: answers.questionId,
      text: answers.textValue,
      points: answers.points,
      feedback: answers.feedback,
      gradedAt: answers.gradedAt,
      nickname: participants.nickname,
    })
    .from(answers)
    .innerJoin(participants, eq(participants.id, answers.participantId))
    .where(eq(answers.sessionId, sessionId))
    .orderBy(asc(participants.nickname));
  return rows
    .flatMap(({ questionId, ...row }) => {
      const q = asked.get(questionId);
      return q?.type === "open_text"
        ? [{ ...row, position: q.position, prompt: q.prompt, maxPoints: q.points, settings: q.settings }]
        : [];
    })
    .sort((a, b) => a.position - b.position);
}
