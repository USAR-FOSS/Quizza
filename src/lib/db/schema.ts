import {
  pgTable,
  primaryKey,
  pgEnum,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { relations, sql, desc } from "drizzle-orm";
import type { QuizSettings, QuestionSettings, QuizSnapshot } from "./schema-types";
export type { QuizSettings, QuestionSettings, QuizSnapshot } from "./schema-types";

/* ------------------------------------------------------------------ *
 *  enums
 * ------------------------------------------------------------------ */

/** The kinds of interactive slides a quiz can hold (Mentimeter-style). */
export const questionType = pgEnum("question_type", [
  "multiple_choice", // pick one (can be scored)
  "true_false", // scored binary
  "poll", // pick one, unscored opinion
  "word_cloud", // free text, aggregated into a cloud
  "scale", // 1..N rating
  "open_text", // free text responses
]);

/** Lifecycle of a run of a quiz. */
export const sessionStatus = pgEnum("session_status", [
  "lobby", // participants joining, not started
  "active", // live: a question is live. scheduled: inside the open window
  "ended",
]);

/** How a session is run. */
export const sessionMode = pgEnum("session_mode", [
  "live", // host-driven, everyone synced to the same question
  "scheduled", // open for a window, players take it self-paced
]);

/* ------------------------------------------------------------------ *
 *  users (for later OIDC via fossclub.tech - optional today)
 * ------------------------------------------------------------------ */

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // OIDC subject identifier; null for email/password accounts.
    subject: text("subject"),
    email: text("email"),
    name: text("name"),
    avatarUrl: text("avatar_url"),
    // scrypt hash for email/password accounts; null for OIDC accounts.
    passwordHash: text("password_hash"),
    role: text("role").notNull().default("host"),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    sessionVersion: integer("session_version").default(1).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    uniqueIndex("users_subject_key").on(t.subject),
    uniqueIndex("users_email_key").on(t.email),
  ],
);

/* ------------------------------------------------------------------ *
 *  quizzes - the reusable template
 * ------------------------------------------------------------------ */

export const quizzes = pgTable(
  "quizzes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // nullable: anonymous creators are allowed (auth is additive later).
    ownerId: uuid("owner_id").references(() => users.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    description: text("description"),
    // lucide icon key shown on the quiz cover (no emoji by product rule).
    coverIcon: text("cover_icon").default("shapes").notNull(),
    // visual theme key the player/host render against.
    theme: text("theme").default("grape").notNull(),
    // free-form settings bag (shuffle, show leaderboard, music, etc.)
    settings: jsonb("settings").$type<QuizSettings>().default({}).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index("quizzes_owner_idx").on(t.ownerId)],
);

/* ------------------------------------------------------------------ *
 *  questions - ordered slides within a quiz
 * ------------------------------------------------------------------ */

export const questions = pgTable(
  "questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    quizId: uuid("quiz_id")
      .references(() => quizzes.id, { onDelete: "cascade" })
      .notNull(),
    position: integer("position").notNull().default(0),
    type: questionType("type").notNull().default("multiple_choice"),
    prompt: text("prompt").notNull(),
    // shown to learners when answers are released
    explanation: text("explanation"),
    mediaUrl: text("media_url"),
    timeLimitSec: integer("time_limit_sec").default(20).notNull(),
    points: integer("points").default(100).notNull(),
    settings: jsonb("settings").$type<QuestionSettings>().default({}).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index("questions_quiz_idx").on(t.quizId, t.position)],
);

/* ------------------------------------------------------------------ *
 *  options - answer choices for choice-type questions
 * ------------------------------------------------------------------ */

export const options = pgTable(
  "options",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    questionId: uuid("question_id")
      .references(() => questions.id, { onDelete: "cascade" })
      .notNull(),
    position: integer("position").notNull().default(0),
    label: text("label").notNull(),
    isCorrect: boolean("is_correct").default(false).notNull(),
    // one of the candy palette keys for the option tile.
    color: text("color"),
  },
  (t) => [index("options_question_idx").on(t.questionId, t.position)],
);

/* ------------------------------------------------------------------ *
 *  sessions - a single live run of a quiz
 * ------------------------------------------------------------------ */

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    quizId: uuid("quiz_id")
      .references(() => quizzes.id, { onDelete: "cascade" })
      .notNull(),
    // short human-typable join code (e.g. "428 193").
    code: text("code").notNull(),
    mode: sessionMode("mode").notNull().default("live"),
    status: sessionStatus("status").notNull().default("lobby"),
    // live mode: whether the current question's results are revealed.
    revealed: boolean("revealed").notNull().default(false),
    // secret the host holds to control the session.
    hostToken: text("host_token").notNull(),
    currentQuestionId: uuid("current_question_id").references(
      () => questions.id,
      {
        onDelete: "set null",
      },
    ),
    // live mode: when the current question went live (for speed scoring).
    questionStartedAt: timestamp("question_started_at", { withTimezone: true }),
    // scheduled mode: the window during which the quiz is open.
    opensAt: timestamp("opens_at", { withTimezone: true }),
    closesAt: timestamp("closes_at", { withTimezone: true }),
    // host-granted extra seconds for the running round; reset on each new round
    // set for assignments: only enrolled learners may join; work after dueAt is marked late
    classId: uuid("class_id").references(() => classes.id, { onDelete: "set null" }),
    dueAt: timestamp("due_at", { withTimezone: true }),
    extensionSec: integer("extension_sec").notNull().default(0),
    // live mode: set while the host holds the running round
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    // accounts and devices the host removed; they cannot join this run again
    removedIds: jsonb("removed_ids").$type<string[]>().notNull().default([]),
    // immutable frozen snapshot of the quiz at launch time
    quizSnapshot: jsonb("quiz_snapshot").$type<QuizSnapshot>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (t) => [
    // only one active (non-ended) session may hold a given code at a time.
    uniqueIndex("sessions_code_active_key")
      .on(t.code)
      .where(sql`${t.status} <> 'ended'`),
    index("sessions_code_created_idx").on(t.code, desc(t.createdAt)),
    index("sessions_quiz_idx").on(t.quizId),
    index("sessions_class_idx").on(t.classId),
  ],
);

/* ------------------------------------------------------------------ *
 *  participants - people in a session (one per device by default)
 * ------------------------------------------------------------------ */

export const participants = pgTable(
  "participants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .references(() => sessions.id, { onDelete: "cascade" })
      .notNull(),
    nickname: text("nickname").notNull(),
    teamName: text("team_name"),
    rosterEmail: text("roster_email"),
    // palette key for the colored monogram avatar (derived from nickname).
    avatarColor: text("avatar_color").default("grape").notNull(),
    avatarUrl: text("avatar_url"),
    score: integer("score").default(0).notNull(),
    // accommodation copied from the class roster at join time
    extraTimePct: integer("extra_time_pct").notNull().default(0),
    // client-held token so a participant can reconnect without re-joining.
    clientToken: text("client_token").notNull(),
    // signed-in participation: ties one attempt to one account.
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    // one-per-device participation: ties one attempt to a device cookie.
    deviceId: text("device_id"),
    joinedAt: timestamp("joined_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index("participants_session_idx").on(t.sessionId),
    uniqueIndex("participants_session_client_key").on(
      t.sessionId,
      t.clientToken,
    ),
    // one attempt per account / per device, when those modes are enabled.
    uniqueIndex("participants_session_user_key")
      .on(t.sessionId, t.userId)
      .where(sql`${t.userId} is not null`),
    uniqueIndex("participants_session_device_key")
      .on(t.sessionId, t.deviceId)
      .where(sql`${t.deviceId} is not null`),
    uniqueIndex("participants_session_roster_email_key")
      .on(t.sessionId, t.rosterEmail)
      .where(sql`${t.rosterEmail} is not null`),
  ],
);

/* ------------------------------------------------------------------ *
 *  answers - one response per participant per question
 * ------------------------------------------------------------------ */

export const answers = pgTable(
  "answers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .references(() => sessions.id, { onDelete: "cascade" })
      .notNull(),
    // No foreign keys to questions or options: editing a quiz must not erase the answers
    // of sessions already played. Their snapshot still describes what was asked.
    questionId: uuid("question_id").notNull(),
    participantId: uuid("participant_id")
      .references(() => participants.id, { onDelete: "cascade" })
      .notNull(),
    optionId: uuid("option_id"),
    textValue: text("text_value"), // word_cloud / open_text
    numberValue: integer("number_value"), // scale
    isCorrect: boolean("is_correct").default(false).notNull(),
    responseMs: integer("response_ms"), // time taken, for speed bonus
    late: boolean("late").notNull().default(false),
    gradedAt: timestamp("graded_at", { withTimezone: true }),
    feedback: text("feedback"),
    points: integer("points").default(0).notNull(),
    powerup: text("powerup").$type<"double" | "shield" | "safety_net" | "attack">(),
    powerupTargetId: uuid("powerup_target_id").references(() => participants.id, {
      onDelete: "set null",
    }),
    attackStolen: integer("attack_stolen").default(0).notNull(),
    attackBlocked: boolean("attack_blocked").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index("answers_question_idx").on(t.questionId),
    index("answers_session_idx").on(t.sessionId),
    index("answers_session_question_idx").on(t.sessionId, t.questionId),
    // a participant answers each question at most once.
    uniqueIndex("answers_unique_response").on(t.questionId, t.participantId),
    index("answers_participant_powerup_idx").on(t.participantId, t.powerup),
    index("answers_attack_target_idx").on(t.sessionId, t.powerupTargetId),
  ],
);

/** A durable first-view timestamp prevents timer resets across refreshes. */
export const questionViews = pgTable(
  "question_views",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    participantId: uuid("participant_id")
      .references(() => participants.id, { onDelete: "cascade" })
      .notNull(),
    questionId: uuid("question_id")
      .references(() => questions.id, { onDelete: "cascade" })
      .notNull(),
    startedAt: timestamp("started_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [uniqueIndex("question_views_once").on(t.participantId, t.questionId)],
);

/** Small uploaded images live alongside the quiz data, including in backups. */
export const uploads = pgTable("uploads", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: uuid("owner_id").references(() => users.id, { onDelete: "cascade" }),
  quizId: uuid("quiz_id").references(() => quizzes.id, { onDelete: "cascade" }),
  participantId: uuid("participant_id").references(() => participants.id, {
    onDelete: "cascade",
  }),
  contentType: text("content_type").notNull(),
  data: text("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
}, (t) => [index("uploads_quiz_idx").on(t.quizId), index("uploads_participant_idx").on(t.participantId)]);

/* ------------------------------------------------------------------ *
 *  relations (for drizzle's relational query API)
 * ------------------------------------------------------------------ */

export const quizzesRelations = relations(quizzes, ({ one, many }) => ({
  owner: one(users, { fields: [quizzes.ownerId], references: [users.id] }),
  questions: many(questions),
  sessions: many(sessions),
}));

export const questionsRelations = relations(questions, ({ one, many }) => ({
  quiz: one(quizzes, { fields: [questions.quizId], references: [quizzes.id] }),
  options: many(options),
}));

export const optionsRelations = relations(options, ({ one }) => ({
  question: one(questions, {
    fields: [options.questionId],
    references: [questions.id],
  }),
}));

export const sessionsRelations = relations(sessions, ({ one, many }) => ({
  quiz: one(quizzes, { fields: [sessions.quizId], references: [quizzes.id] }),
  participants: many(participants),
  answers: many(answers),
}));

export const participantsRelations = relations(
  participants,
  ({ one, many }) => ({
    session: one(sessions, {
      fields: [participants.sessionId],
      references: [sessions.id],
    }),
    answers: many(answers),
  }),
);

export const answersRelations = relations(answers, ({ one }) => ({
  session: one(sessions, {
    fields: [answers.sessionId],
    references: [sessions.id],
  }),
  question: one(questions, {
    fields: [answers.questionId],
    references: [questions.id],
  }),
  participant: one(participants, {
    fields: [answers.participantId],
    references: [participants.id],
  }),
  option: one(options, {
    fields: [answers.optionId],
    references: [options.id],
  }),
}));

/* single-use links for email verification and password recovery */
export const authTokens = pgTable(
  "auth_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: text("purpose").notNull(),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("auth_tokens_hash_key").on(t.tokenHash), index("auth_tokens_user_idx").on(t.userId)],
);

/* scoped credentials for external API clients; only the hash is stored */
export const apiTokens = pgTable(
  "api_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    tokenHash: text("token_hash").notNull(),
    scopes: jsonb("scopes").$type<string[]>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("api_tokens_hash_key").on(t.tokenHash), index("api_tokens_owner_idx").on(t.ownerId)],
);

/* owner-registered endpoints for signed session events */
export const webhooks = pgTable(
  "webhooks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    sealedSecret: text("sealed_secret").notNull(),
    lastStatus: text("last_status"),
    lastDeliveryAt: timestamp("last_delivery_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("webhooks_owner_idx").on(t.ownerId)],
);

/* events still owed to an endpoint; a row is removed once delivered or given up */
export const webhookDeliveries = pgTable(
  "webhook_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    webhookId: uuid("webhook_id").notNull().references(() => webhooks.id, { onDelete: "cascade" }),
    event: jsonb("event").notNull(),
    attempts: integer("attempts").default(0).notNull(),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("webhook_deliveries_due_idx").on(t.nextAttemptAt)],
);

/* one row per round deadline, used when REVEAL_SCHEDULER=postgres */
export const revealJobs = pgTable(
  "reveal_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id").notNull().references(() => sessions.id, { onDelete: "cascade" }),
    questionId: uuid("question_id").notNull(),
    questionStartedAt: timestamp("question_started_at", { withTimezone: true }).notNull(),
    // Claiming moves this forward by the lease, so a job whose worker died comes due again.
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("reveal_jobs_due_idx").on(t.dueAt)],
);

/* a teacher's private group of learners */
export const classes = pgTable(
  "classes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    joinCode: text("join_code").notNull(),
    // null: made before codes expired; replacing the code gives it a date
    codeExpiresAt: timestamp("code_expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("classes_code_key").on(t.joinCode), index("classes_owner_idx").on(t.ownerId)],
);

export const enrollments = pgTable(
  "enrollments",
  {
    classId: uuid("class_id").notNull().references(() => classes.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    extraTimePct: integer("extra_time_pct").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.classId, t.userId] }), index("enrollments_user_idx").on(t.userId)],
);

/* moderated audience questions for one room */
export const audienceQuestions = pgTable(
  "audience_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id").notNull().references(() => sessions.id, { onDelete: "cascade" }),
    participantId: uuid("participant_id").notNull().references(() => participants.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    status: text("status").$type<"pending" | "approved" | "answered" | "hidden">().notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("audience_questions_session_idx").on(t.sessionId, t.status)],
);

export const audienceVotes = pgTable(
  "audience_votes",
  {
    questionId: uuid("question_id").notNull().references(() => audienceQuestions.id, { onDelete: "cascade" }),
    participantId: uuid("participant_id").notNull().references(() => participants.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.questionId, t.participantId] }), index("audience_votes_participant_idx").on(t.participantId)],
);

/* the owner's own model provider; the key is sealed and never sent back */
export const aiSettings = pgTable("ai_settings", {
  ownerId: uuid("owner_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(),
  model: text("model").notNull(),
  baseUrl: text("base_url"),
  sealedKey: text("sealed_key"),
  keyHint: text("key_hint"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
