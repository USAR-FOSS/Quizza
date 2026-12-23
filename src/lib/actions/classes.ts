"use server";

import { randomBytes } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { answers, classes, enrollments, participants, quizzes, sessions } from "@/lib/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { askedQuestions, requireClass } from "@/lib/gradebook";
import { ipFromHeaders } from "@/lib/client-ip";
import { rateLimit } from "@/lib/rate-limit";
import { createSession } from "@/lib/sessions";
import { headers } from "next/headers";

type Result = { ok: true } | { error: string };
const id = z.string().uuid();

async function userId(): Promise<string> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Sign in first.");
  return user.id;
}

export async function createClass(name: string): Promise<Result> {
  const owner = await userId();
  const parsed = z.string().trim().min(1).max(80).safeParse(name);
  if (!parsed.success) return { error: "Give the class a name." };
  await db.insert(classes).values({ ownerId: owner, name: parsed.data, ...newCode() });
  revalidatePath("/classes");
  return { ok: true };
}

const CODE_DAYS = 30;
const newCode = () => ({
  joinCode: randomBytes(5).toString("hex").toUpperCase(),
  codeExpiresAt: new Date(Date.now() + CODE_DAYS * 86_400_000),
});

/** A new code; the old one stops working at once. Enrolled learners stay. */
export async function rotateClassCode(classId: string): Promise<void> {
  await requireClass(await userId(), classId);
  await db.update(classes).set(newCode()).where(eq(classes.id, classId));
  revalidatePath(`/classes/${classId}`);
}

export async function joinClass(code: string): Promise<Result> {
  const learner = await userId();
  if (!(await rateLimit(`class-join:${ipFromHeaders(await headers())}`, 60, 60_000)).ok)
    return { error: "Too many attempts. Wait a minute." };
  const [found] = await db.select().from(classes).where(eq(classes.joinCode, String(code).trim().toUpperCase().slice(0, 20)));
  if (!found) return { error: "No class has that code." };
  if (found?.codeExpiresAt && found.codeExpiresAt.getTime() <= Date.now())
    return { error: "That code has expired. Ask your teacher for a new one." };
  await db.insert(enrollments).values({ classId: found.id, userId: learner }).onConflictDoNothing();
  revalidatePath("/classes");
  return { ok: true };
}

export async function leaveClass(classId: string): Promise<void> {
  const learner = await userId();
  await db.delete(enrollments).where(and(eq(enrollments.classId, id.parse(classId)), eq(enrollments.userId, learner)));
  revalidatePath("/classes");
}

export async function deleteClass(classId: string): Promise<void> {
  const owner = await userId();
  await requireClass(owner, classId);
  // Open assignments must not turn into public rooms once the class is gone.
  await db.update(sessions).set({ status: "ended", endedAt: new Date() }).where(and(eq(sessions.classId, classId), sql`${sessions.status} <> 'ended'`));
  await db.delete(classes).where(eq(classes.id, classId));
  revalidatePath("/classes");
}

export async function setLearner(classId: string, learnerId: string, extraTimePct: number | null): Promise<void> {
  await requireClass(await userId(), classId);
  const where = and(eq(enrollments.classId, classId), eq(enrollments.userId, id.parse(learnerId)));
  if (extraTimePct === null) await db.delete(enrollments).where(where);
  else await db.update(enrollments).set({ extraTimePct: z.number().int().min(0).max(200).parse(extraTimePct) }).where(where);
  revalidatePath(`/classes/${classId}`);
}

export async function assignQuiz(input: unknown): Promise<Result> {
  const owner = await userId();
  const parsed = z
    .object({ classId: id, quizId: id, dueAt: z.string().datetime(), lateDays: z.number().int().min(0).max(30) })
    .safeParse(input);
  if (!parsed.success) return { error: "Pick a quiz and a due date." };
  const { classId, quizId, lateDays } = parsed.data;
  const due = new Date(parsed.data.dueAt);
  if (due.getTime() < Date.now()) return { error: "The due date is in the past." };
  await requireClass(owner, classId);
  try {
    const created = await createSession(
      { quizId, mode: "scheduled", opensAt: new Date().toISOString(), closesAt: new Date(due.getTime() + lateDays * 86_400_000).toISOString() },
      owner,
    );
    await db.update(sessions).set({ classId, dueAt: due }).where(eq(sessions.id, created.id));
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not create the assignment." };
  }
  revalidatePath(`/classes/${classId}`);
  return { ok: true };
}

/** Manual mark for an open-text answer; the learner's total moves by the difference. */
export async function gradeAnswer(input: unknown): Promise<Result> {
  const owner = await userId();
  const parsed = z.object({ answerId: id, points: z.number().int().min(0), feedback: z.string().trim().max(500) }).safeParse(input);
  if (!parsed.success) return { error: "Enter a whole number of points." };
  const { answerId, points, feedback } = parsed.data;
  const [target] = await db
    .select({ questionId: answers.questionId, quizId: sessions.quizId, quizSnapshot: sessions.quizSnapshot })
    .from(answers)
    .innerJoin(sessions, eq(sessions.id, answers.sessionId))
    .innerJoin(quizzes, eq(quizzes.id, sessions.quizId))
    .where(and(eq(answers.id, answerId), eq(quizzes.ownerId, owner)));
  const question = target && (await askedQuestions(target)).get(target.questionId);
  if (question?.type !== "open_text") return { error: "Answer not found." };
  if (points > question.points) return { error: `This question is worth ${question.points} points.` };
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ old: answers.points, participantId: answers.participantId })
      .from(answers)
      .where(eq(answers.id, answerId))
      .for("update");
    if (!row) return { error: "Answer not found." };
    await tx.update(answers).set({ points, feedback: feedback || null, gradedAt: new Date() }).where(eq(answers.id, answerId));
    await tx.update(participants).set({ score: sql`${participants.score} + ${points - row.old}` }).where(eq(participants.id, row.participantId));
    return { ok: true as const };
  });
}
