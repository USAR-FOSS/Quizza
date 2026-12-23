import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { classes, enrollments, participants, questions, quizzes, sessions, users, answers } from "@/lib/db/schema";
import { csvField } from "@/lib/csv";
import { HttpError } from "@/lib/api/http";

export async function requireClass(ownerId: string, classId: string) {
  const [row] = /^[0-9a-f-]{36}$/i.test(classId)
    ? await db.select().from(classes).where(and(eq(classes.id, classId), eq(classes.ownerId, ownerId)))
    : [];
  if (!row) throw new HttpError(404, "class_not_found", "Class not found");
  return row;
}

/** One row per enrolled learner, one score column per assignment. Emails only when asked for. */
export async function gradebookCsv(ownerId: string, classId: string, withEmails: boolean): Promise<string> {
  await requireClass(ownerId, classId);
  const [learners, work] = await Promise.all([
    db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(enrollments)
      .innerJoin(users, eq(users.id, enrollments.userId))
      .where(eq(enrollments.classId, classId))
      .orderBy(asc(users.name)),
    db
      .select({ id: sessions.id, title: quizzes.title, createdAt: sessions.createdAt })
      .from(sessions)
      .innerJoin(quizzes, eq(quizzes.id, sessions.quizId))
      .where(eq(sessions.classId, classId))
      .orderBy(asc(sessions.createdAt)),
  ]);
  const ids = work.map((w) => w.id);
  const attempts = ids.length
    ? await db.select().from(participants).where(inArray(participants.sessionId, ids))
    : [];
  const lateIds = ids.length
    ? await db.select({ participantId: answers.participantId }).from(answers).where(and(inArray(answers.sessionId, ids), eq(answers.late, true)))
    : [];
  const late = new Set(lateIds.map((l) => l.participantId));
  const byKey = new Map(attempts.map((a) => [`${a.sessionId}:${a.userId}`, a]));

  const header = ["learner", ...(withEmails ? ["email"] : []), ...work.map((w) => `${w.title} (${w.createdAt.toISOString().slice(0, 10)})`)];
  const rows = learners.map((l, i) => [
    l.name?.trim() || `Learner ${i + 1}`,
    ...(withEmails ? [l.email ?? ""] : []),
    ...work.map((w) => {
      const a = byKey.get(`${w.id}:${l.id}`);
      return a ? `${a.score}${late.has(a.id) ? " (late)" : ""}` : "";
    }),
  ]);
  return [header, ...rows].map((r) => r.map(csvField).join(",")).join("\n");
}

/** Open-text answers of one session, for the quiz owner to mark. */
export async function openTextAnswers(ownerId: string, sessionId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return [];
  return db
    .select({
      answerId: answers.id,
      text: answers.textValue,
      points: answers.points,
      feedback: answers.feedback,
      gradedAt: answers.gradedAt,
      nickname: participants.nickname,
      prompt: questions.prompt,
      maxPoints: questions.points,
      settings: questions.settings,
    })
    .from(answers)
    .innerJoin(questions, eq(questions.id, answers.questionId))
    .innerJoin(participants, eq(participants.id, answers.participantId))
    .innerJoin(sessions, eq(sessions.id, answers.sessionId))
    .innerJoin(quizzes, eq(quizzes.id, sessions.quizId))
    .where(and(eq(answers.sessionId, sessionId), eq(questions.type, "open_text"), eq(quizzes.ownerId, ownerId)))
    .orderBy(asc(questions.position), asc(participants.nickname));
}
