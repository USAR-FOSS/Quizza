import { and, eq, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { seededShuffle } from "@/lib/shuffle";

const jar = new Map<string, string>();
const signedIn = vi.hoisted(() => ({ user: null as null | { id: string; subject: string | null; passwordHash: string | null; sessionVersion: number } }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/auth", async (original) => ({
  ...(await original<typeof import("@/lib/auth")>()),
  getCurrentUser: async () => signedIn.user,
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

  const me = async (id: string) => (await db.select().from(s.users).where(eq(s.users.id, id)))[0];
  const person = async (name: string) =>
    (await db.insert(s.users).values({ email: `${name}-${stamp}@example.org`, name }).returning())[0];
  const live = async (settings = {}) => {
    const room = await seed({ status: "lobby" }, settings);
    const { controlSession } = await import("@/lib/sessions");
    const act = (action: Parameters<typeof controlSession>[2]) => controlSession(room.code, "host", action);
    const row = async () => (await db.select().from(s.sessions).where(eq(s.sessions.id, room.session.id)))[0];
    return { ...room, act, row };
  };

  it("holds a paused round: no answers, no reveal, same time left on resume", async () => {
    const { submitAnswer } = await import("@/lib/sessions");
    const { buildSnapshots } = await import("@/lib/realtime/snapshot");
    const { settleDueQuestion } = await import("@/lib/realtime/settlement");
    const room = await live();
    await room.act("start");
    const started = (await room.row()).questionStartedAt!;
    await room.act("pause");
    await room.act("pause");
    const held = await room.row();
    expect((await buildSnapshots(room.session.id)).player.question!.pausedRemainingSec).toBeGreaterThan(15);
    await expect(submitAnswer(room.code, { questionId: held.currentQuestionId!, clientToken: room.player.clientToken, textValue: "x" }))
      .rejects.toMatchObject({ code: "paused" });
    await expect(room.act("extend")).rejects.toMatchObject({ code: "paused" });
    await new Promise((done) => setTimeout(done, 50));
    const job = { sessionId: room.session.id, questionId: held.currentQuestionId!, questionStartedAt: started.toISOString() };
    expect(await settleDueQuestion(job)).toEqual({ status: "stale" });
    await room.act("resume");
    const resumed = await room.row();
    expect(resumed.pausedAt).toBeNull();
    expect(resumed.questionStartedAt!.getTime() - started.getTime()).toBeGreaterThanOrEqual(50);
    // the callback scheduled before the pause no longer matches the round
    expect(await settleDueQuestion(job)).toEqual({ status: "stale" });
  });

  it("keeps a removed player out, and the cap holds under parallel joins", async () => {
    const { joinSession, kickParticipant } = await import("@/lib/sessions");
    const room = await live({ maxParticipants: 3 });
    const join = (n: number) => joinSession(room.code, { nickname: `N${n}` }, { userId: null, deviceId: `device-${n}` });
    const results = await Promise.allSettled([1, 2, 3, 4, 5].map(join));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    const n = results.findIndex((r) => r.status === "fulfilled") + 1;
    const first = results[n - 1] as PromiseFulfilledResult<{ id: string }>;
    await kickParticipant(room.code, "host", first.value.id);
    await expect(join(n)).rejects.toMatchObject({ code: "removed" });
    await expect(join(9)).resolves.toMatchObject({ nickname: "N9" });
  });

  it("shows and marks what the session asked, after the quiz is edited", async () => {
    const { buildSnapshots } = await import("@/lib/realtime/snapshot");
    const { openTextAnswers } = await import("@/lib/gradebook");
    const { gradeAnswer } = await import("@/lib/actions/classes");
    const { getParticipantReview } = await import("@/lib/sessions");
    const room = await seed({ status: "ended" });
    const asked = { id: room.qs[0].id, position: 0, type: "open_text" as const, prompt: "As asked", explanation: null, mediaUrl: null, timeLimitSec: 20, points: 10, settings: {}, options: [] };
    await db.update(s.sessions).set({
      currentQuestionId: room.qs[0].id, revealed: true,
      quizSnapshot: { id: room.quiz.id, title: "As launched", coverIcon: "shapes", theme: "grape", settings: {}, questions: [asked] },
    }).where(eq(s.sessions.id, room.session.id));
    const [answer] = await db.insert(s.answers)
      .values({ sessionId: room.session.id, questionId: room.qs[0].id, participantId: room.player.id, textValue: "mine" })
      .returning();
    await db.delete(s.questions).where(eq(s.questions.id, room.qs[0].id));

    expect((await buildSnapshots(room.session.id)).host.quiz.title).toBe("As launched");
    expect(await openTextAnswers(ownerId, room.session.id)).toMatchObject([{ prompt: "As asked", maxPoints: 10, text: "mine" }]);
    signedIn.user = await me(ownerId);
    await expect(gradeAnswer({ answerId: answer.id, points: 11, feedback: "" })).resolves.toHaveProperty("error");
    await expect(gradeAnswer({ answerId: answer.id, points: 7, feedback: "Nearly" })).resolves.toEqual({ ok: true });
    signedIn.user = null;
    const review = await getParticipantReview(room.code, room.player.id, { clientToken: room.player.clientToken });
    expect(review.breakdown[0]).toMatchObject({ prompt: "As asked", pointsAwarded: 7, feedback: "Nearly" });
  });

  it("classes: codes can be replaced, outsiders get nothing, extra time and lateness are per learner", async () => {
    const classes = await import("@/lib/actions/classes");
    const { gradebookCsv } = await import("@/lib/gradebook");
    const { joinSession, listQuestions, issueViewToken, submitAnswer } = await import("@/lib/sessions");
    const [quick, extra, outsider] = await Promise.all(["quick", "extra", "outsider"].map(person));
    const [room1] = await db.insert(s.classes).values({ ownerId, name: "C", joinCode: `A${stamp}` }).returning();
    for (const learner of [quick, extra]) {
      signedIn.user = learner;
      await expect(classes.joinClass(room1.joinCode)).resolves.toEqual({ ok: true });
    }
    signedIn.user = outsider;
    await expect(classes.rotateClassCode(room1.id)).rejects.toThrow("Class not found");
    signedIn.user = await me(ownerId);
    await classes.rotateClassCode(room1.id);
    await classes.setLearner(room1.id, extra.id, 50);
    signedIn.user = outsider;
    await expect(classes.joinClass(room1.joinCode)).resolves.toHaveProperty("error");
    const code = async () => (await db.select().from(s.classes).where(eq(s.classes.id, room1.id)))[0];
    const fresh = await code();
    expect(fresh.codeExpiresAt!.getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);
    await db.update(s.classes).set({ codeExpiresAt: new Date(Date.now() - 1) }).where(eq(s.classes.id, room1.id));
    await expect(classes.joinClass(fresh.joinCode)).resolves.toHaveProperty("error", expect.stringContaining("expired"));

    const room = await seed({ mode: "scheduled", classId: room1.id, dueAt: new Date(Date.now() - 1000), closesAt: new Date(Date.now() + 60_000) });
    await db.update(s.questions).set({ type: "open_text" }).where(eq(s.questions.quizId, room.quiz.id));
    const join = (user: { id: string }) => joinSession(room.code, { nickname: "L" }, { userId: user.id, deviceId: null });
    await expect(join(outsider)).rejects.toMatchObject({ code: "not_enrolled" });
    const tokens = [];
    for (const learner of [quick, extra]) {
      signedIn.user = learner;
      tokens.push((await join(learner)).clientToken);
    }
    signedIn.user = quick;
    expect((await listQuestions(room.code, tokens[0])).questions[0].timeLimitSec).toBe(20);
    const view = await issueViewToken(room.code, room.qs[0].id, tokens[0]);
    await submitAnswer(room.code, { questionId: room.qs[0].id, clientToken: tokens[0], textValue: "a", viewToken: view.viewToken });
    signedIn.user = extra;
    expect((await listQuestions(room.code, tokens[1])).questions[0].timeLimitSec).toBe(30);
    // a change of policy does not touch an attempt already running
    signedIn.user = await me(ownerId);
    await classes.setLearner(room1.id, extra.id, 100);
    signedIn.user = extra;
    expect((await listQuestions(room.code, tokens[1])).questions[0].timeLimitSec).toBe(30);

    const csv = await gradebookCsv(ownerId, room1.id, false);
    expect(csv.split("\n")[0]).toContain(`learner_id,learner,T (`);
    expect(csv.split("\n")[0]).toContain(`[${room.session.id}]`);
    expect(csv).toContain(`${quick.id},quick,"0 (incomplete, ungraded, late)"`);
    expect(csv).toContain(`${extra.id},extra,0 (incomplete)`);
    expect(csv).not.toContain("@example.org");

    await db.update(s.sessions).set({ closesAt: new Date(Date.now() - 1) }).where(eq(s.sessions.id, room.session.id));
    signedIn.user = quick;
    await expect(submitAnswer(room.code, { questionId: room.qs[1].id, clientToken: tokens[0], textValue: "b" }))
      .rejects.toMatchObject({ code: "session_not_open" });
    signedIn.user = null;
  });

  it("is on time at the due instant, late one millisecond after, closed after the close instant", async () => {
    const { joinSession, issueViewToken, submitAnswer, listQuestions } = await import("@/lib/sessions");
    const now = Date.now() + 1000;
    const room = await seed({ mode: "scheduled", dueAt: new Date(now), closesAt: new Date(now + 1000) });
    await db.update(s.questions).set({ type: "open_text" }).where(eq(s.questions.quizId, room.quiz.id));
    const { clientToken } = await joinSession(room.code, { nickname: "D" }, { userId: null, deviceId: "due" });
    await listQuestions(room.code, clientToken);
    const tokens = await Promise.all(room.qs.slice(0, 3).map((q) => issueViewToken(room.code, q.id, clientToken)));
    const submit = (i: number) => submitAnswer(room.code, { questionId: room.qs[i].id, clientToken, textValue: "a", viewToken: tokens[i].viewToken });
    vi.useFakeTimers({ now, toFake: ["Date"] });
    try {
      await submit(0);
      vi.setSystemTime(now + 1);
      await submit(1);
      vi.setSystemTime(now + 1001);
      await expect(submit(2)).rejects.toMatchObject({ code: "session_not_open" });
    } finally {
      vi.useRealTimers();
    }
    const rows = await db.select().from(s.answers).where(eq(s.answers.sessionId, room.session.id));
    expect(Object.fromEntries(rows.map((r) => [r.questionId, r.late]))).toEqual({ [room.qs[0].id]: false, [room.qs[1].id]: true });
  });

  it("releases explanations only when the answer policy does", async () => {
    const { getResults } = await import("@/lib/sessions");
    const explanationFor = async (revealAnswers: "at_end" | "never", status: "active" | "ended") => {
      const room = await seed({ status }, { revealAnswers });
      await db.update(s.questions).set({ explanation: "because" }).where(eq(s.questions.id, room.qs[0].id));
      const results = await getResults(room.code, { hostToken: null, clientToken: null });
      return results.questionStats[0]?.explanation ?? null;
    };
    expect(await explanationFor("at_end", "active")).toBeNull();
    expect(await explanationFor("never", "ended")).toBeNull();
    expect(await explanationFor("at_end", "ended")).toBe("because");
  });

  it("a polling room scores nobody and shows no leaderboard", async () => {
    const { getResults, submitAnswer } = await import("@/lib/sessions");
    const room = await live({ polling: true, leaderboard: "never", speedBonus: false });
    await db.update(s.questions).set({ type: "poll" }).where(eq(s.questions.quizId, room.quiz.id));
    const rows = await db.insert(s.options).values(room.qs.map((q) => ({ questionId: q.id, label: "Tea" }))).returning();
    await room.act("start");
    const current = (await room.row()).currentQuestionId!;
    await submitAnswer(room.code, { questionId: current, clientToken: room.player.clientToken, optionId: rows.find((o) => o.questionId === current)!.id });
    await room.act("end");
    const results = await getResults(room.code, { hostToken: null, clientToken: null });
    expect(results.leaderboard).toEqual([]);
    expect(results.questionStats.flatMap((q) => q.options.map((o) => o.isCorrect))).not.toContain(true);
    const [player] = await db.select().from(s.participants).where(eq(s.participants.id, room.player.id));
    expect(player.score).toBe(0);
  });

  it("audience questions stay hidden until approved and take one vote per player", async () => {
    const qna = await import("@/lib/qna");
    const room = await seed();
    const [other] = await db.insert(s.participants).values({ sessionId: room.session.id, nickname: "Q", clientToken: `o-${room.code}` }).returning();
    const asker = { clientToken: room.player.clientToken };
    const voter = { clientToken: other.clientToken };
    await qna.askAudienceQuestion(room.code, asker, "why is it so");
    expect(await qna.listAudienceQuestions(room.code, voter)).toEqual([]);
    const [{ id }] = await qna.listAudienceQuestions(room.code, { hostToken: "host" });
    await expect(qna.toggleVote(room.code, voter, id)).rejects.toMatchObject({ status: 404 });
    await expect(qna.moderateQuestion(room.code, voter, id, "approved")).rejects.toMatchObject({ status: 403 });
    await qna.moderateQuestion(room.code, { hostToken: "host" }, id, "approved");
    await qna.toggleVote(room.code, voter, id);
    // a reconnect reads the same state back
    expect(await qna.listAudienceQuestions(room.code, voter)).toMatchObject([{ votes: 1, voted: true, mine: false }]);
    await qna.toggleVote(room.code, voter, id);
    expect(await qna.listAudienceQuestions(room.code, voter)).toMatchObject([{ votes: 0, voted: false }]);
  });

  it("imports what it exports, all or nothing, for its owner only", async () => {
    const { exportOwnedQuiz, importPortableQuiz } = await import("@/lib/quiz-import");
    const room = await seed();
    const types = ["multiple_choice", "true_false", "poll", "word_cloud"] as const;
    for (const [i, type] of types.entries()) {
      await db.update(s.questions).set({ type }).where(eq(s.questions.id, room.qs[i].id));
      if (i < 3) await db.insert(s.options).values(["A", "B"].map((label, position) => ({ questionId: room.qs[i].id, label, position, color: "grape", isCorrect: position === 0 })));
    }
    await db.insert(s.questions).values((["scale", "open_text"] as const).map((type, i) => ({ quizId: room.quiz.id, type, position: 4 + i, prompt: type })));
    const exported = await exportOwnedQuiz(ownerId, room.quiz.id);
    expect(exported.quiz.questions.map((q) => q.type)).toEqual([...types, "scale", "open_text"]);
    expect(JSON.stringify(exported)).not.toMatch(new RegExp(`${ownerId}|${room.quiz.id}|hostToken|clientToken`));
    const copy = await importPortableQuiz(ownerId, exported);
    expect((await exportOwnedQuiz(ownerId, copy.quizId)).quiz).toEqual(exported.quiz);

    const count = async () => (await db.select().from(s.quizzes).where(eq(s.quizzes.ownerId, ownerId))).length;
    const before = await count();
    // a NUL byte passes the schema and fails in Postgres on the last question
    const bad = structuredClone(exported);
    bad.quiz.questions.at(-1)!.prompt = "a\u0000";
    await expect(importPortableQuiz(ownerId, bad)).rejects.toThrow();
    expect(await count()).toBe(before);
    await expect(exportOwnedQuiz((await person("thief")).id, room.quiz.id)).rejects.toMatchObject({ status: 404 });
  });

  it("API tokens work only within their scope, lifetime and owner", async () => {
    const { requireApiUser, newApiToken } = await import("@/lib/api-tokens");
    const { hashToken } = await import("@/lib/account-tokens");
    const make = async (values: Record<string, unknown> = {}) => {
      const token = newApiToken();
      await db.insert(s.apiTokens).values({ ownerId, name: "t", scopes: ["quiz:read"], tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 60_000), ...values });
      return new NextRequest("http://q.test/x", { headers: { authorization: `Bearer ${token}` } });
    };
    await expect(requireApiUser(await make(), "quiz:read")).resolves.toBe(ownerId);
    await expect(requireApiUser(await make(), "quiz:write")).rejects.toMatchObject({ status: 403 });
    await expect(requireApiUser(await make({ expiresAt: new Date(Date.now() - 1) }), "quiz:read")).rejects.toMatchObject({ status: 401 });
    await expect(requireApiUser(await make({ revokedAt: new Date() }), "quiz:read")).rejects.toMatchObject({ status: 401 });
  });

  it("password reset: one use, ends other sessions, is rate limited and tells nothing", async () => {
    vi.stubEnv("SMTP_URL", "smtp://127.0.0.1:1");
    const account = await import("@/lib/actions/account");
    const { issueAccountToken } = await import("@/lib/account-tokens");
    const user = await person("reset");
    const token = await issueAccountToken(user.id, "reset_password");
    await expect(account.resetPassword({ token, password: "new-password-1" })).resolves.toEqual({ ok: true });
    await expect(account.resetPassword({ token, password: "new-password-2" })).resolves.toHaveProperty("error");
    expect((await me(user.id)).sessionVersion).toBe(user.sessionVersion + 1);
    const ask = () => account.requestPasswordReset({ email: `nobody-${stamp}@example.org` });
    for (let i = 0; i < 3; i++) await expect(ask()).resolves.toEqual({ ok: true });
    await expect(ask()).resolves.toHaveProperty("error");
    vi.unstubAllEnvs();
  });

  it("unlinks a sign-in only with the password, and linking needs a fresh session", async () => {
    const { unlinkSignIn } = await import("@/lib/actions/account");
    const { hashPassword, createSessionCookie, signedInRecently } = await import("@/lib/auth");
    const user = await person("linked");
    await db.update(s.users).set({ subject: `sub-${stamp}`, passwordHash: await hashPassword("right-password") }).where(eq(s.users.id, user.id));
    signedIn.user = await me(user.id);
    await expect(unlinkSignIn("wrong-password")).resolves.toEqual({ error: "Wrong password." });
    await expect(unlinkSignIn("right-password")).resolves.toEqual({ ok: true });
    expect(await me(user.id)).toMatchObject({ subject: null, sessionVersion: user.sessionVersion + 1 });
    signedIn.user = null;
    await createSessionCookie(user.id);
    expect(await signedInRecently()).toBe(true);
    vi.useFakeTimers({ now: Date.now() + 11 * 60_000, toFake: ["Date"] });
    expect(await signedInRecently()).toBe(false);
    vi.useRealTimers();
  });

  it("deleting an account needs proof, takes its quizzes, and leaves only an unnamed score elsewhere", async () => {
    const { deleteAccount } = await import("@/lib/actions/account");
    const { hashPassword, createSessionCookie } = await import("@/lib/auth");
    const user = await person("leaving");
    await db.update(s.users).set({ passwordHash: await hashPassword("right-password") }).where(eq(s.users.id, user.id));
    const [own] = await db.insert(s.quizzes).values({ ownerId: user.id, title: "Mine" }).returning();
    const room = await seed();
    await db.update(s.participants).set({ userId: user.id, rosterEmail: user.email, avatarUrl: "/x.png", score: 70 }).where(eq(s.participants.id, room.player.id));
    await db.insert(s.uploads).values({ participantId: room.player.id, contentType: "image/png", data: "eA==" });
    const other = await seed();

    signedIn.user = await me(user.id);
    await expect(deleteAccount("wrong-password")).resolves.toEqual({ error: "Wrong password." });
    await expect(deleteAccount("delete")).resolves.toEqual({ error: "Wrong password." });
    expect(await me(user.id)).toBeTruthy();
    await expect(deleteAccount("right-password")).resolves.toEqual({ ok: true });

    expect(await me(user.id)).toBeUndefined();
    expect(await db.select().from(s.quizzes).where(eq(s.quizzes.id, own.id))).toEqual([]);
    expect(await db.select().from(s.uploads).where(eq(s.uploads.participantId, room.player.id))).toEqual([]);
    const player = async (id: string) => (await db.select().from(s.participants).where(eq(s.participants.id, id)))[0];
    expect(await player(room.player.id)).toMatchObject({ nickname: "Deleted player", userId: null, rosterEmail: null, avatarUrl: null, score: 70 });
    expect((await player(other.player.id)).nickname).toBe("P");

    // Without a password: the word, and a fresh sign-in.
    const oidc = await person("leaving-oidc");
    signedIn.user = await me(oidc.id);
    jar.clear();
    await expect(deleteAccount("delete")).resolves.toHaveProperty("error");
    await createSessionCookie(oidc.id);
    await expect(deleteAccount("")).resolves.toHaveProperty("error");
    await expect(deleteAccount("delete")).resolves.toEqual({ ok: true });
    expect(await me(oidc.id)).toBeUndefined();
    signedIn.user = null;
  });

  it("a live answer counts once, scores once, and is refused when the round is over", async () => {
    const { submitAnswer } = await import("@/lib/sessions");
    const room = await seed();
    const q = room.qs[0].id;
    const [right] = await db.insert(s.options).values([{ questionId: q, label: "A", isCorrect: true }, { questionId: q, label: "B" }]).returning();
    const answer = () => submitAnswer(room.code, { questionId: q, clientToken: room.player.clientToken, optionId: right.id });
    const set = (values: Record<string, unknown>) => db.update(s.sessions).set(values).where(eq(s.sessions.id, room.session.id));
    const saved = () => db.select().from(s.answers).where(eq(s.answers.sessionId, room.session.id));

    await set({ currentQuestionId: q, questionStartedAt: new Date(Date.now() - 60_000) });
    await expect(answer()).rejects.toMatchObject({ code: "question_expired" });
    // Inside the second of grace the first check allows, but past the deadline the database enforces.
    await set({ questionStartedAt: new Date(Date.now() - 20_300) });
    await expect(answer()).rejects.toMatchObject({ code: "question_expired" });
    expect(await saved()).toEqual([]);

    // The host reveals while the answer is on its way: it waits for the lock, then finds the round closed.
    await set({ questionStartedAt: new Date() });
    let late: Promise<unknown> | undefined;
    await db.transaction(async (tx) => {
      await tx.update(s.sessions).set({ revealed: true }).where(eq(s.sessions.id, room.session.id));
      late = answer().catch((e) => e);
      await new Promise((r) => setTimeout(r, 300));
    });
    expect(await late).toMatchObject({ code: "question_expired" });
    expect(await saved()).toEqual([]);

    await set({ revealed: false });
    const tries = await Promise.allSettled(Array.from({ length: 5 }, answer));
    expect(tries.filter((t) => t.status === "fulfilled")).toHaveLength(1);
    for (const t of tries) if (t.status === "rejected") expect(t.reason).toMatchObject({ code: "already_answered" });
    const rows = await saved();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ optionId: right.id, isCorrect: true, late: false });
    expect(rows[0].points).toBeGreaterThan(0);
    const [player] = await db.select().from(s.participants).where(eq(s.participants.id, room.player.id));
    expect(player.score).toBe(rows[0].points);
  });

  it("the upload cleanup deletes only old files that nothing points at", async () => {
    const { execFileSync } = await import("node:child_process");
    const room = await seed();
    const file = async (age: number) =>
      (await db.insert(s.uploads).values({ quizId: room.quiz.id, contentType: "image/png", data: "eA==", createdAt: new Date(Date.now() - age * 86_400_000) }).returning())[0].id;
    const [cover, icon, question, avatar, snapshot, orphan, fresh] = await Promise.all([30, 30, 30, 30, 30, 30, 1].map(file));
    const url = (id: string) => `/api/v1/uploads/${id}.png`;
    await db.update(s.quizzes).set({ settings: { coverImage: url(cover), iconImage: url(icon) } }).where(eq(s.quizzes.id, room.quiz.id));
    await db.update(s.questions).set({ mediaUrl: url(question) }).where(eq(s.questions.id, room.qs[0].id));
    await db.update(s.participants).set({ avatarUrl: url(avatar) }).where(eq(s.participants.id, room.player.id));
    await db.update(s.sessions).set({ quizSnapshot: { id: room.quiz.id, title: url(snapshot), coverIcon: "shapes", theme: "grape", settings: {}, questions: [] } })
      .where(eq(s.sessions.id, room.session.id));
    const left = async () => (await db.select({ id: s.uploads.id }).from(s.uploads).where(eq(s.uploads.quizId, room.quiz.id))).map((r) => r.id).sort();
    const run = (...args: string[]) => execFileSync(process.execPath, ["scripts/cleanup-uploads.mjs", ...args], { encoding: "utf8" });
    expect(run()).toContain("would delete");
    expect(await left()).toHaveLength(7);
    run("--delete");
    expect(await left()).toEqual([cover, icon, question, avatar, snapshot, fresh].sort());
    expect(await left()).not.toContain(orphan);
  });

  it("Postgres reveal jobs: late, early, stale, crashed and concurrent", async () => {
    vi.stubEnv("REVEAL_SCHEDULER", "postgres");
    const { scheduleReveal } = await import("@/lib/realtime/scheduler");
    const { revealDue } = await import("@/lib/realtime/reveal-worker");
    const running = async (secondsAgo: number) => {
      const room = await seed({ questionStartedAt: new Date(Date.now() - secondsAgo * 1000) });
      await db.update(s.sessions).set({ currentQuestionId: room.qs[0].id }).where(eq(s.sessions.id, room.session.id));
      const job = { sessionId: room.session.id, questionId: room.qs[0].id, questionStartedAt: room.session.questionStartedAt!.toISOString() };
      return { id: room.session.id, job };
    };
    const revealed = async (id: string) => (await db.select({ r: s.sessions.revealed }).from(s.sessions).where(eq(s.sessions.id, id)))[0].r;
    const jobs = (id: string) => db.select().from(s.revealJobs).where(eq(s.revealJobs.sessionId, id));
    const past = Date.now() - 1000;

    const late = await running(500);
    await expect(scheduleReveal(late.job, past)).resolves.toEqual({ mode: "postgres" });
    await Promise.all([revealDue(), revealDue(), revealDue()]);
    expect([await revealed(late.id), (await jobs(late.id)).length]).toEqual([true, 0]);

    // The round was extended after this job was written.
    const early = await running(0);
    await scheduleReveal(early.job, past);
    await revealDue();
    expect(await revealed(early.id)).toBe(false);
    expect((await jobs(early.id))[0].dueAt.getTime()).toBeGreaterThan(Date.now());

    const stale = await running(500);
    await scheduleReveal({ ...stale.job, questionStartedAt: new Date(0).toISOString() }, past);
    await revealDue();
    expect([await revealed(stale.id), (await jobs(stale.id)).length]).toEqual([false, 0]);

    // Another worker claimed the job and died: nothing until its lease ends, then it is picked up.
    const crashed = await running(500);
    await scheduleReveal(crashed.job, Date.now() + 30_000);
    await revealDue();
    expect(await revealed(crashed.id)).toBe(false);
    await db.update(s.revealJobs).set({ dueAt: new Date(past) }).where(eq(s.revealJobs.sessionId, crashed.id));
    await revealDue();
    expect([await revealed(crashed.id), (await jobs(crashed.id)).length]).toEqual([true, 0]);
    vi.unstubAllEnvs();
  });

  it("has the indexes its lookups need", async () => {
    const rows = await db.execute(sql`select indexname from pg_indexes where schemaname = 'public'`);
    expect(rows.map((r) => r.indexname)).toEqual(expect.arrayContaining([
      "audience_votes_participant_idx", "enrollments_user_idx", "sessions_class_idx", "uploads_quiz_idx", "uploads_participant_idx",
    ]));
  });
});
