/**
 * Client-safe realtime types. No server imports, so player and host UIs can use
 * these directly. The SSE stream sends a role-appropriate snapshot on every
 * phase change, plus a light answered-count tick to the host during a question.
 */

export type LivePhase = "lobby" | "question" | "reveal" | "ended";

export interface LiveOption {
  id: string;
  label: string;
  color: string | null;
}

export interface LiveQuestion {
  id: string;
  type: string;
  prompt: string;
  mediaUrl: string | null;
  settings: { scaleMin?: number; scaleMax?: number };
  timeLimitSec: number;
  startedAt: string | null;
  /** Seconds left while the host holds the round; clocks stand still. Null otherwise. */
  pausedRemainingSec?: number | null;
  index: number; // 0-based position in the quiz
  total: number;
  options: LiveOption[];
}

export interface LiveLeaderboardEntry {
  participantId: string;
  nickname: string;
  teamName?: string | null;
  avatarColor: string;
  avatarUrl?: string | null;
  score: number;
  rank: number;
}

export interface RevealTally {
  optionId: string;
  count: number;
}

export interface PlayerSnapshot {
  serverNow?: number;
  /** Set on receipt by the browser, not a scoring input. */
  clockOffsetMs?: number;
  phase: LivePhase;
  quiz: {
    title: string;
    theme: string;
    powerups?: boolean;
    polling?: boolean;
    powerupUses?: number;
    powerupTypes?: import("@/lib/db/schema-types").Powerup[];
    coverImage?: string | null;
    iconImage?: string | null;
    coverIcon?: string;
  };
  participantCount: number;
  /** Lobby avatars currently connected to the live room, independent of scores. */
  onlineParticipants: Array<Pick<LiveLeaderboardEntry, "participantId" | "nickname" | "avatarColor" | "avatarUrl">>;
  question: LiveQuestion | null;
  reveal: {
    correctOptionId: string | null;
    tallies: RevealTally[];
    totalAnswers: number;
    textValues: string[];
    numberAverage: number | null;
    /** released together with the correct answer */
    explanation?: string | null;
  } | null;
  leaderboard: LiveLeaderboardEntry[];
  /** Searchable attack targets are fetched separately; never expose scores here. */
}

export interface HostSnapshot extends PlayerSnapshot {
  answeredCount: number;
  correctOptionId: string | null; // the host always knows the answer
  /** Who has locked in, and at the reveal what each chose. Never sent for polls. */
  answeredIds?: string[];
  picks?: Record<string, string>;
  /** The last reaction from each player; kept by the browser only. */
  reactions?: Record<string, { text: string; at: number }>;
}

export type LiveEvent =
  | { kind: "state"; player: PlayerSnapshot; host: HostSnapshot }
  | { kind: "tick"; answeredCount: number; by?: string }
  | { kind: "reaction"; by: string; reaction: string }
  | {
      kind: "participant_changed";
      participant: LiveLeaderboardEntry;
      joined: boolean;
      /** Removed by the host: their own stream closes. */
      kicked?: boolean;
    };
