import { ROOMS } from "@/lib/rooms";
import type { QuestionType } from "@/lib/db/schema-types";

/** Human-facing metadata for each question type, used across builder and player. */
export const QUESTION_TYPES: Record<
  QuestionType,
  {
    label: string;
    blurb: string;
    hasOptions: boolean; // does it use the options table?
    scorable: boolean; // can answers be right or wrong?
  }
> = {
  multiple_choice: {
    label: "Multiple choice",
    blurb: "Players pick one option. Mark the correct one to score it.",
    hasOptions: true,
    scorable: true,
  },
  true_false: {
    label: "True or false",
    blurb: "A binary question with one correct answer.",
    hasOptions: true,
    scorable: true,
  },
  poll: {
    label: "Poll",
    blurb: "Gather opinions. No correct answer.",
    hasOptions: true,
    scorable: false,
  },
  word_cloud: {
    label: "Word cloud",
    blurb: "Short free text, aggregated into a cloud.",
    hasOptions: false,
    scorable: false,
  },
  scale: {
    label: "Scale",
    blurb: "Rate on a number scale.",
    hasOptions: false,
    scorable: false,
  },
  open_text: {
    label: "Open text",
    blurb: "Longer free-form responses.",
    hasOptions: false,
    scorable: false,
  },
};

export const QUESTION_TYPE_ORDER: QuestionType[] = [
  "multiple_choice",
  "true_false",
  "poll",
  "word_cloud",
  "scale",
  "open_text",
];

/** Candy palette keys usable as option tile colors, themes, and avatars. */
export const OPTION_COLORS = [
  "grape",
  "coral",
  "sky",
  "mint",
  "sun",
  "lime",
] as const;
export type OptionColor = (typeof OPTION_COLORS)[number];
export const COLOR_TEXT: Record<OptionColor, string> = {
  grape: "text-[#16130f]",
  coral: "text-[#16130f]",
  sky: "text-[#16130f]",
  mint: "text-[#16130f]",
  sun: "text-[#16130f]",
  lime: "text-[#16130f]",
};

/** Answer inks are fixed so they read the same in every room. */
export const COLOR_HEX: Record<OptionColor, string> = {
  grape: "#c3a6ff",
  coral: "#ff8a66",
  sky: "#6cc4ff",
  mint: "#4fe0a5",
  sun: "#ffcc33",
  lime: "#cbec52",
};

/** Tailwind background classes per palette key (kept static so JIT picks them up). */
export const COLOR_BG: Record<OptionColor, string> = {
  grape: "bg-[#c3a6ff]",
  coral: "bg-[#ff8a66]",
  sky: "bg-[#6cc4ff]",
  mint: "bg-[#4fe0a5]",
  sun: "bg-[#ffcc33]",
  lime: "bg-[#cbec52]",
};

/** Themes a quiz can wear (drives the player and host accent). */
export const THEMES = Object.entries(ROOMS).map(([key, room]) => ({ key, label: room.label, swatch: room.ground }));

/**
 * Cover icon keys for quizzes. Each maps to a lucide icon in
 * src/components/ui/quiz-icons.tsx. No emoji by product rule.
 */
export const COVER_ICONS = [
  "shapes",
  "zap",
  "target",
  "rocket",
  "flame",
  "lightbulb",
  "trophy",
  "brain",
  "puzzle",
  "star",
  "flask",
  "gamepad",
  "globe",
  "music",
  "book",
  "code",
  "food",
  "leaf",
] as const;
export type CoverIcon = (typeof COVER_ICONS)[number];

export const DEFAULTS = {
  timeLimitSec: 20,
  points: 100,
  optionsPerQuestion: 4,
  maxOptions: 8,
  scaleMin: 1,
  scaleMax: 5,
};
