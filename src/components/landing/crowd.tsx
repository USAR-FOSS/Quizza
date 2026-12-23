"use client";

import { useEffect, useState } from "react";
import { Stage, useVerdict } from "@/components/stage/stage";
import { COLOR_HEX } from "@/lib/quiz-constants";
import { cn } from "@/lib/utils";

const inks = Object.values(COLOR_HEX);
const room = Array.from({ length: 36 }, (_, i) => ({ id: `guest-${i}`, color: inks[(i * 7 + Math.floor(i / 5)) % inks.length] }));

export function LandingCrowd() {
  return <Stage className="h-56 w-full sm:h-72" label="A crowd of quiz players waiting for the question" scene={{ mode: "crowd", players: room }} />;
}

const options = ["Venus", "Mercury", "Mars", "Jupiter"];
const picks = room.map((_, i) => (i % 9 === 0 ? 2 : i % 7 === 0 ? 3 : i % 3 === 0 ? 0 : 1));
const steps = [
  ["Ask", "Your question fills the wall. Phones turn into big buttons."],
  ["Lock in", "Each answer makes its player hop, so the room sees who is still thinking."],
  ["Reveal", "Everyone walks to their answer. The wrong platforms give way."],
] as const;

/** A sample round on a loop, played exactly as the projector plays it. */
export function LandingRound() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => (t + 1) % 24), 500);
    return () => clearInterval(id);
  }, []);
  const step = tick < 4 ? 0 : tick < 12 ? 1 : 2;
  const answered = step === 0 ? 0 : Math.min(room.length, (tick - 3) * 5);
  const verdict = useVerdict(step === 2 ? "demo" : null);

  return (
    <div>
      <div className="rounded-3xl bg-[#0a4f6e] p-4 text-[#eefcff] sm:p-6">
        <p className="stencil text-3xl sm:text-5xl">Which planet is closest to the Sun?</p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {options.map((o, i) => (
            <p
              key={o}
              className={cn(
                "rounded-xl px-3 py-2 text-lg font-bold text-[#16130f] transition-opacity",
                verdict && i !== 1 && "opacity-40",
                verdict && i === 1 && "ring-4 ring-[#eefcff]",
              )}
              style={{ backgroundColor: inks[i] }}
            >
              {String.fromCharCode(65 + i)} {o}
            </p>
          ))}
        </div>
        <Stage
          className="h-64 sm:h-96"
          label="Animation: the crowd answers, walks to four platforms and the wrong ones drop"
          scene={
            step < 2
              ? { mode: "crowd", players: room, answered: room.slice(0, answered).map((p) => p.id) }
              : { mode: "bins", correct: 1, pads: options.map((_, i) => ({ label: String(i), color: inks[i] })), players: room.map((p, i) => ({ ...p, pad: picks[i] })) }
          }
        />
      </div>
      <ol className="mt-5 grid gap-4 sm:grid-cols-3">
        {steps.map(([name, text], i) => (
          <li key={name} className={cn("border-t-4 pt-3", i === step ? "border-grape" : "border-ink/15")}>
            <h3 className="stencil text-3xl text-grape">{name}</h3>
            <p className="mt-1 text-lg">{text}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
