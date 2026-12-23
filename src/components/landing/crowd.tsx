"use client";

import { useEffect, useState } from "react";
import { Stage } from "@/components/stage/stage";
import { COLOR_HEX } from "@/lib/quiz-constants";

const inks = Object.values(COLOR_HEX);
const colors = Array.from({ length: 140 }, (_, i) => inks[(i * 7 + Math.floor(i / 5)) % inks.length]);
const bins = [31, 74, 22, 13].map((count, i) => ({ count, color: inks[i] }));

/** A sample round on a loop: the room gathers, answers, and the right pile stays. */
export function LandingCrowd() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setStep((s) => (s + 1) % 2), 5200);
    return () => clearInterval(id);
  }, []);
  return (
    <Stage
      className="h-64 w-full sm:h-80"
      label="Animation: a crowd of player blocks sorts itself into answer piles"
      scene={step === 0 ? { mode: "crowd", colors, answered: 0 } : { mode: "bins", colors: [], bins, correct: 1 }}
    />
  );
}
