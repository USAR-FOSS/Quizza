"use client";

import { useEffect, useRef, useState } from "react";
import { Stage, useReducedMotionPref } from "@/components/stage/stage";
import { guests, inks } from "@/components/landing/crowd";
import type { Scene } from "@/lib/stage-layout";

const steps = [
  { wall: "482 913", title: "Put a code on the wall", text: "People type six digits and a nickname. Any phone, no app and no account." },
  { wall: "Is Pluto a planet?", title: "Ask them anything", text: "Six kinds of question, with images and timers. Everyone answers at the same moment." },
  { wall: "", title: "See who knew", text: "The podium comes first. Then every answer, question by question, in a file you can keep." },
];

const names = ["Asha", "Dev", "Meera"];
const pads = [{ label: "Yes", color: inks[1] }, { label: "No", color: inks[2] }];
const crowd = guests.slice(0, 11);

/** The same people in every step: they arrive, they answer, three of them win. */
export function Story() {
  const still = useReducedMotionPref();
  const root = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [step, setStep] = useState(0);
  const [here, setHere] = useState(3);

  useEffect(() => {
    const load = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "600px" });
    load.observe(root.current!);
    // The step crossing the middle of the screen is the one on stage.
    const middle = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setStep(Number((e.target as HTMLElement).dataset.step))),
      { rootMargin: "-50% 0px -50% 0px" },
    );
    root.current!.querySelectorAll("[data-step]").forEach((el) => middle.observe(el));
    return () => { load.disconnect(); middle.disconnect(); };
  }, []);

  useEffect(() => {
    if (!near || step !== 0) return;
    const id = setInterval(() => setHere((n) => Math.min(crowd.length, n + 1)), 260);
    return () => clearInterval(id);
  }, [near, step]);

  const scene: Scene =
    step === 0
      ? { mode: "crowd", players: still ? crowd : crowd.slice(0, here) }
      : step === 1
        ? { mode: "bins", correct: null, pads, players: crowd.map((p, i) => ({ ...p, pad: i % 5 < 2 ? 0 : 1 })) }
        : { mode: "podium", top: crowd.slice(0, 3).map((p, i) => ({ ...p, name: names[i] })), rest: crowd.slice(3) };

  return (
    <div ref={root} className="mx-auto grid max-w-6xl px-5 sm:px-8 lg:grid-cols-[5fr_7fr] lg:gap-12">
      <div className="sticky top-16 z-10 -mx-5 h-[42svh] bg-paper sm:-mx-8 lg:order-2 lg:mx-0 lg:h-[calc(100svh-4rem)] lg:py-16">
        {near && <Stage className="h-full w-full" label={`Quiz players on a stage: ${steps[step].title}`} scene={scene} />}
        <p aria-hidden="true" className={"headline pointer-events-none absolute inset-x-0 top-5 text-center text-4xl tabular-nums text-grape lg:top-[16%] lg:text-6xl"}>
          {steps[step].wall}
        </p>
      </div>
      <ol>
        {steps.map(({ title, text }, i) => (
          <li key={title} data-step={i} className="flex min-h-[58svh] flex-col justify-center lg:min-h-[calc(100svh-4rem)]">
            <h2 className="headline text-4xl sm:text-5xl lg:text-6xl">{title}</h2>
            <p className="mt-5 max-w-sm text-lg leading-relaxed text-ink-soft">{text}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
