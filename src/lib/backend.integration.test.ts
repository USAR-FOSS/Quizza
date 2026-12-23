import { and, eq, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { seededShuffle } from "@/lib/shuffle";

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
}));

// Needs a migrated database: DB_TESTS=1 with DATABASE_URL.
describe.skipIf(!process.env.DB_TESTS)("backend against Postgres", () => {
  const stamp = Date.now();
  let db: typeof import("@/lib/db").db;
  let s: typeof import("@/lib/db/schema");
  let ownerId: string;
  let room = 0;

  beforeAll(async () => {
    vi.stubEnv("DB_POOL_MAX", "10");
    ({ db } = await import("@/lib/db"));
    s = await import("@/lib/db/schema");
    [{ id: ownerId }] = await db.insert(s.users).values({ email: `be-${stamp}@example.org` }).returning();
  });
  afterAll(async () => {
    await db.delete(s.users).where(eq(s.users.id, ownerId));
  });

  async function seed(session: Record<string, unknown> = {}, settings = {}) {
    const [quiz] = await db.insert(s.quizzes).values({ ownerId, title: "T", settings }).returning();
    const qs = await db.insert(s.questions)
      .values([0, 1, 2, 3].map((position) => ({ quizId: quiz.id, position, prompt: `Q${position}` })))
      .returning();
    const code = `T${stamp}${room++}`;
    const [row] = await db.insert(s.sessions)
      .values({ quizId: quiz.id, code, hostToken: "host", status: "active", ...session })
      .returning();
    const [player] = await db.insert(s.participants)
      .values({ sessionId: row.id, nickname: "P", clientToken: `c-${code}` })
      .returning();
    return { code, quiz, qs: qs.sort((a, b) => a.position - b.position), session: row, player };
  }

  it("scorecard hides the running round and questions not reached, in the shuffled order", async () => {
    const { getParticipantReview } = await import("@/lib/sessions");
    const room = await seed({}, { shuffleQuestions: true, leaderboard: "per_question" });
    const order = seededShuffle(room.qs, `live:${room.session.id}`);
    await db.update(s.sessions).set({ currentQuestionId: order[1].id }).where(eq(s.sessions.id, room.session.id));
    await db.insert(s.answers).values(order.slice(0, 2).map((q, i) => ({
      sessionId: room.session.id, questionId: q.id, participantId: room.player.id,
      isCorrect: true, points: 100 + i, powerup: "attack" as const, attackStolen: 7,
    })));
    await db.update(s.participants).set({ score: 201 }).where(eq(s.participants.id, room.player.id));

    const review = await getParticipantReview(room.code, room.player.id, { clientToken: room.player.clientToken });
    expect(review.breakdown.map((b) => b.questionId)).toEqual([order[0].id, order[1].id]);
    expect(review.breakdown[1]).toMatchObject({ isCorrect: null, pointsAwarded: null, attackStolen: 0 });
    expect(review.participant).toMatchObject({ score: 100, rank: null });
    const host = await getParticipantReview(room.code, room.player.id, { hostToken: "host" });
    expect(host.breakdown).toHaveLength(4);
    expect(host.participant).toMatchObject({ score: 201, rank: 1 });
  });

  it("keeps the three open questions limit under parallel requests", async () => {
    const { askAudienceQuestion } = await import("@/lib/qna");
    const room = await seed();
    const results = await Promise.allSettled(Array.from({ length: 8 }, () =>
      askAudienceQuestion(room.code, { clientToken: room.player.clientToken }, "why is it so")));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
  });

  it("keeps the upload allowance under parallel uploads", async () => {
    const { POST } = await import("@/app/api/v1/uploads/route");
    const room = await seed();
    await db.insert(s.uploads).values({ participantId: room.player.id, contentType: "image/png", data: "a".repeat(6 * 1024 * 1024 - 1) });
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
    const statuses = await Promise.all(Array.from({ length: 5 }, async () => (await POST(new NextRequest("http://q.test/api/v1/uploads", {
      method: "POST",
      headers: { origin: "http://q.test", host: "q.test", "x-room-code": room.code, "x-client-token": room.player.clientToken },
      body: png,
    }), {})).status));
    expect(statuses.sort()).toEqual([201, 413, 413, 413, 413]);
  });

  it("announces the end of a session once, however it ends", async () => {
    const { resolveSession } = await import("@/lib/sessions");
    const { terminateSessionAsAdmin } = await import("@/lib/admin");
    const [hook] = await db.insert(s.webhooks).values({ ownerId, url: "https://hook.invalid/", sealedSecret: "x" }).returning();
    const { seal } = await import("@/lib/secret-box");
    await db.update(s.webhooks).set({ sealedSecret: seal("k", "webhook") }).where(eq(s.webhooks.id, hook.id));
    const scheduled = await seed({ mode: "scheduled", closesAt: new Date(Date.now() - 1000) });
    const live = await seed();
    const ends = async (sessionId: string) => (await db.select().from(s.webhookDeliveries).where(and(
      eq(s.webhookDeliveries.webhookId, hook.id),
      sql`${s.webhookDeliveries.event}->'data'->>'sessionId' = ${sessionId}`,
    ))).length;

    await Promise.all([resolveSession(scheduled.code), resolveSession(scheduled.code)]);
    await terminateSessionAsAdmin(live.session.id);
    await terminateSessionAsAdmin(live.session.id);
    await new Promise((done) => setTimeout(done, 500));
    expect(await ends(scheduled.session.id)).toBe(1);
    expect(await ends(live.session.id)).toBe(1);
  });

  it("answers a double-submitted registration with a message, not a crash", async () => {
    const { registerAction } = await import("@/lib/actions/auth");
    const email = `twice-${stamp}@example.org`;
    const results = await Promise.all([0, 1].map(() => registerAction({ email, password: "long-enough-1" })));
    expect(results).toContainEqual({ ok: true });
    expect(results).toContainEqual({ error: "An account with that email already exists" });
    await db.delete(s.users).where(eq(s.users.email, email));
  });

  it("keeps the answers of a finished session when its question is edited away", async () => {
    const room = await seed({ status: "ended" });
    const [option] = await db.insert(s.options).values({ questionId: room.qs[0].id, label: "A" }).returning();
    await db.insert(s.answers).values({
      sessionId: room.session.id, questionId: room.qs[0].id, participantId: room.player.id, optionId: option.id,
    });
    await db.delete(s.options).where(eq(s.options.id, option.id));
    await db.delete(s.questions).where(eq(s.questions.id, room.qs[0].id));
    const kept = await db.select().from(s.answers).where(eq(s.answers.sessionId, room.session.id));
    expect(kept).toMatchObject([{ questionId: room.qs[0].id, optionId: option.id }]);
  });

  it("releases a self-paced question only when its timer starts", async () => {
    const { listQuestions, issueViewToken, getParticipantReview } = await import("@/lib/sessions");
    const room = await seed({ mode: "scheduled", closesAt: new Date(Date.now() + 60_000) });
    const token = room.player.clientToken;
    expect((await listQuestions(room.code, token)).questions[0]).not.toHaveProperty("prompt");
    const view = await issueViewToken(room.code, room.qs[0].id, token);
    expect(view.question).toMatchObject({ id: room.qs[0].id, prompt: "Q0" });
    const listed = (await listQuestions(room.code, token)).questions;
    expect(listed.filter((q) => "prompt" in q)).toHaveLength(1);
    const review = await getParticipantReview(room.code, room.player.id, { clientToken: token });
    expect(review.breakdown.map((b) => b.prompt)).toEqual(["Q0"]);
  });

  it("has the indexes its lookups need", async () => {
    const rows = await db.execute(sql`select indexname from pg_indexes where schemaname = 'public'`);
    expect(rows.map((r) => r.indexname)).toEqual(expect.arrayContaining([
      "audience_votes_participant_idx", "enrollments_user_idx", "sessions_class_idx", "uploads_quiz_idx", "uploads_participant_idx",
    ]));
  });
});
