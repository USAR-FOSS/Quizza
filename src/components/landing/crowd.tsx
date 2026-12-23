"use client";

import { useEffect, useState } from "react";
import { Stage, useVerdict } from "@/components/stage/stage";
import { Button } from "@/components/ui/button";
import { questions } from "@/components/landing/demo-quiz";
import { COLOR_HEX } from "@/lib/quiz-constants";
import { cn } from "@/lib/utils";

const inks = Object.values(COLOR_HEX);
const guests = Array.from({ length: 29 }, (_, i) => ({ id: `guest-${i}`, color: inks[(i * 7 + Math.floor(i / 5)) % inks.length] }));
const you = { id: "you", name: "You", color: "#ffc23d" };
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
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="stencil text-4xl sm:text-5xl">{q.prompt}</h2>
        <p role="status" className="text-lg font-semibold text-ink-soft">
          {picked === null
            ? locked < guests.length ? "Pick one. The room is locking in." : "29 of 30 are in. Waiting for you."
            : !verdict ? "All in." : picked === q.correct
              ? `Right, with ${count(q.correct) - 1} others.`
              : `${count(q.correct)} people had it. You did not.`}
        </p>
      </div>
      <Stage
        className="h-60 w-full sm:h-72"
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
              "flex min-h-20 items-center gap-2 rounded-2xl px-3 text-left text-base font-bold text-[#1f1036] shadow-pop-lg transition enabled:hover:-translate-y-1 enabled:active:translate-y-1 enabled:active:shadow-none sm:gap-3 sm:px-4 sm:text-xl",
              picked === i && "outline-4 outline-offset-2 outline-[#ffc23d]",
              verdict && i !== q.correct && "opacity-45",
            )}
            style={{ backgroundColor: inks[i], "--side": `color-mix(in oklab, ${inks[i]}, black 40%)` } as React.CSSProperties}
          >
            <span className="stencil text-2xl sm:text-4xl">{String.fromCharCode(65 + i)}</span>
            <span className="min-w-0 flex-1">{option}</span>
            {verdict && <span className="stencil text-2xl sm:text-4xl">{count(i)}</span>}
          </button>
        ))}
      </div>
      <div className="mt-5 flex min-h-11 flex-wrap items-center gap-4">
        {verdict && (
          <>
            <p className="text-lg">{q.fact}</p>
            <Button onClick={() => { setPicked(null); setLocked(0); setRound((n) => n + 1); }}>Next question</Button>
          </>
        )}
      </div>
    </div>
  );
}

export function LandingPodium() {
  return (
    <Stage
      className="h-72 w-full sm:h-96"
      label="Three players on the podium with the room behind them"
      scene={{ mode: "podium", top: [{ ...you, note: "2,840" }, { ...guests[1], name: "Asha", note: "2,610" }, { ...guests[2], name: "Dev", note: "2,455" }], rest: guests.slice(3) }}
    />
  );
}
