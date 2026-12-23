import { COLOR_HEX } from "@/lib/quiz-constants";
import { seedOf } from "@/lib/stage-layout";

export type Person = { id: string; color: string; variant: number; pick: number | null };
export type Room = { step: number; people: Person[]; top: Person[]; revealed: boolean; correct: number };

/** Height of the answer strip the piles stand on, as a share of the frame. */
export const FLOOR = 0.17;
/** First, second, third: podium blocks as shares of the frame. */
export const PLACES = [
  { left: 0.36, width: 0.28, height: 0.4 },
  { left: 0.08, width: 0.28, height: 0.3 },
  { left: 0.64, width: 0.28, height: 0.23 },
];

const inks = Object.values(COLOR_HEX);
// Two in five are right; the rest have a favourite wrong answer.
const guesses = [1, 0, 1, 2, 1, 3, 1, 0, 2, 1, 0, 3];

export function seat(pick: number | null): Person[] {
  const guests = Array.from({ length: 35 }, (_, i) => {
    const id = `guest-${i}`;
    return { id, color: inks[(i * 7 + Math.floor(i / 5)) % inks.length], variant: seedOf(id), pick: guesses[i % guesses.length] };
  });
  // The visitor stands in the middle of the front row, and answers last.
  return [...guests.slice(0, 5), { id: "you", color: "#ffc64d", variant: 7 * 16 + 0, pick }, ...guests.slice(5)];
}
