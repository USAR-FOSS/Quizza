"use client";

import { useEffect, useState } from "react";
import { Stage, useVerdict } from "@/components/stage/stage";
import { Button } from "@/components/ui/button";
import { questions } from "@/components/landing/demo-quiz";
import { COLOR_HEX } from "@/lib/quiz-constants";
import { cn } from "@/lib/utils";

export const inks = Object.values(COLOR_HEX);
export const guests = Array.from({ length: 29 }, (_, i) => ({ id: `guest-${i}`, color: inks[(i * 7 + Math.floor(i / 5)) % inks.length] }));
const you = { id: "you", name: "You", color: "#ffc64d" };
// The visitor stands in the middle of the front row.
const room = [...guests.slice(0, 5), you, ...guests.slice(5)];

/** About half the room is right; the rest spread out. */
const guess = (i: number, correct: number) => (i % 2 ? correct : (Math.floor(i / 2) + correct + 1) % 4);

/** A real round: the room locks in, then waits for the visitor. */
export function LandingRoom() {
  const [round, setRound] = useState(0);
  const [locked, setLocked] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const q = questions[round % questions.length];
  const verdict = useVerdict(picked === null ? null : String(round));

  useEffect(() => {
    const id = setInterval(() => setLocked((n) => Math.min(guests.length, n + 1)), 320);
    return () => clearInterval(id);
  }, [round]);

  const picks = guests.map((_, i) => guess(i, q.correct));
  const count = (pad: number) => picks.filter((p) => p === pad).length + (picked === pad ? 1 : 0);

  return (
    <div className="rounded-[2rem] border-2 border-ink bg-grape-tint p-5 shadow-pop-lg sm:px-8 sm:py-7">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="headline text-3xl sm:text-4xl">{q.prompt}</h2>
        <p role="status" className="text-lg font-semibold text-ink-soft">
          {picked === null
            ? locked < guests.length ? "Pick one. The room is locking in." : "29 of 30 are in. Waiting for you."
            : !verdict ? "All in." : picked === q.correct
              ? `Right, with ${count(q.correct) - 1} others.`
              : `${count(q.correct)} people had it. You did not.`}
        </p>
      </div>
      <Stage
        className="h-60 w-full sm:h-[clamp(15rem,34svh,24rem)]"
        label="A crowd of quiz players waiting for the question"
        scene={
          picked === null
            ? { mode: "crowd", players: room, answered: guests.slice(0, locked).map((p) => p.id) }
            : {
                mode: "bins",
                correct: q.correct,
                pads: q.options.map((_, i) => ({ label: String(i), color: inks[i] })),
                players: room.map((p) => ({ ...p, pad: p === you ? picked : picks[guests.indexOf(p)] })),
              }
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {q.options.map((option, i) => (
          <button
            key={option}
            type="button"
            disabled={picked !== null}
            aria-pressed={picked === i}
            onClick={() => setPicked(i)}
            className={cn(
              "flex min-h-20 items-center gap-2 rounded-2xl border-2 border-ink px-3 text-left font-display text-base font-bold text-ink shadow-pop transition enabled:hover:-translate-y-0.5 enabled:active:translate-x-[3px] enabled:active:translate-y-[3px] enabled:active:shadow-none sm:gap-3 sm:px-4 sm:text-xl",
              picked === i && "outline-4 outline-offset-2 outline-grape",
              verdict && i !== q.correct && "opacity-45",
            )}
            style={{ backgroundColor: inks[i] }}
          >
            <span className={cn("headline text-2xl sm:inline sm:text-3xl", verdict && "hidden")}>{String.fromCharCode(65 + i)}</span>
            <span className="min-w-0 flex-1">{option}</span>
            {verdict && <span className="headline text-2xl sm:text-3xl">{count(i)}</span>}
          </button>
        ))}
      </div>
      {verdict && (
        <div className="mt-5 flex flex-wrap items-center gap-4">
            <p className="text-lg">{q.fact}</p>
            <Button onClick={() => { setPicked(null); setLocked(0); setRound((n) => n + 1); }}>Next question</Button>
        </div>
      )}
    </div>
  );
}
