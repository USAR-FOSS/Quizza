import { and, asc, count, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { audienceQuestions, audienceVotes, participants, sessions } from "@/lib/db/schema";
import { HttpError } from "@/lib/api/http";
import { isClean } from "@/lib/moderation";

export type Viewer = { hostToken?: string | null; clientToken?: string | null };
export type AudienceQuestion = {
  id: string;
  text: string;
  status: "pending" | "approved" | "answered" | "hidden";
  votes: number;
  mine: boolean;
  voted: boolean;
};

/** Who is asking: the host of this room, or a joined player. */
async function viewerOf(code: string, viewer: Viewer) {
  const [session] = await db
    .select({ id: sessions.id, hostToken: sessions.hostToken, status: sessions.status })
    .from(sessions)
    .where(eq(sessions.code, code))
    .orderBy(desc(sessions.createdAt))
    .limit(1);
  if (!session) throw new HttpError(404, "session_not_found", "Session not found");
  if (viewer.hostToken && viewer.hostToken === session.hostToken) return { session, host: true, participantId: null };
  const [player] = viewer.clientToken
    ? await db
        .select({ id: participants.id })
        .from(participants)
        .where(and(eq(participants.sessionId, session.id), eq(participants.clientToken, viewer.clientToken)))
    : [];
  if (!player) throw new HttpError(401, "unauthorized", "Join this room first");
  return { session, host: false, participantId: player.id };
}

/** Players see approved questions and their own; the host sees everything. Never who asked. */
export async function listAudienceQuestions(code: string, viewer: Viewer): Promise<AudienceQuestion[]> {
  const { session, host, participantId } = await viewerOf(code, viewer);
  const rows = await db
    .select({
      id: audienceQuestions.id,
      text: audienceQuestions.text,
      status: audienceQuestions.status,
      participantId: audienceQuestions.participantId,
      votes: count(audienceVotes.participantId),
    })
    .from(audienceQuestions)
    .leftJoin(audienceVotes, eq(audienceVotes.questionId, audienceQuestions.id))
    .where(eq(audienceQuestions.sessionId, session.id))
    .groupBy(audienceQuestions.id)
    .orderBy(desc(count(audienceVotes.participantId)), asc(audienceQuestions.createdAt))
    .limit(500);
  const voted = new Set(
    participantId
      ? (await db.select({ id: audienceVotes.questionId }).from(audienceVotes).where(eq(audienceVotes.participantId, participantId))).map((v) => v.id)
      : [],
  );
  return rows
    .filter((r) => host || r.participantId === participantId || r.status === "approved" || r.status === "answered")
    .map((r) => ({
      id: r.id,
      text: r.text,
      status: r.status,
      votes: r.votes,
      mine: r.participantId === participantId,
      voted: voted.has(r.id),
    }));
}

export async function askAudienceQuestion(code: string, viewer: Viewer, text: string): Promise<void> {
  const { session, participantId } = await viewerOf(code, viewer);
  if (!participantId) throw new HttpError(403, "forbidden", "Players ask questions");
  if (session.status === "ended") throw new HttpError(409, "session_ended", "This session has ended");
  if (!isClean(text)) throw new HttpError(422, "rejected", "Please rephrase that");
  await db.transaction(async (tx) => {
    // One player's parallel requests queue here, so the limit holds.
    await tx.select({ id: participants.id }).from(participants).where(eq(participants.id, participantId)).for("no key update");
    const [{ n }] = await tx
      .select({ n: count() })
      .from(audienceQuestions)
      .where(and(eq(audienceQuestions.participantId, participantId), inArray(audienceQuestions.status, ["pending", "approved"])));
    if (n >= 3) throw new HttpError(429, "too_many", "Wait until one of your questions is answered");
    await tx.insert(audienceQuestions).values({ sessionId: session.id, participantId, text });
  });
}

export async function toggleVote(code: string, viewer: Viewer, questionId: string): Promise<void> {
  const { session, participantId } = await viewerOf(code, viewer);
  if (!participantId) throw new HttpError(403, "forbidden", "Players vote");
  const [question] = await db
    .select({ id: audienceQuestions.id })
    .from(audienceQuestions)
    .where(and(eq(audienceQuestions.id, questionId), eq(audienceQuestions.sessionId, session.id), ne(audienceQuestions.status, "hidden"), sql`${audienceQuestions.status} <> 'pending'`));
  if (!question) throw new HttpError(404, "question_not_found", "Question not found");
  const removed = await db
    .delete(audienceVotes)
    .where(and(eq(audienceVotes.questionId, questionId), eq(audienceVotes.participantId, participantId)))
    .returning();
  if (!removed.length) await db.insert(audienceVotes).values({ questionId, participantId }).onConflictDoNothing();
}

export async function moderateQuestion(code: string, viewer: Viewer, questionId: string, status: AudienceQuestion["status"]): Promise<void> {
  const { session, host } = await viewerOf(code, viewer);
  if (!host) throw new HttpError(403, "forbidden", "Only the host can moderate");
  await db.update(audienceQuestions).set({ status }).where(and(eq(audienceQuestions.id, questionId), eq(audienceQuestions.sessionId, session.id)));
}
