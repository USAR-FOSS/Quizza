"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotionPref } from "@/components/stage/stage";
import { Button } from "@/components/ui/button";
import { JoinCode } from "@/components/landing/join-code";
import { FLOOR, PLACES, seat } from "@/components/landing/room";
import { COLOR_HEX } from "@/lib/quiz-constants";
import { cn } from "@/lib/utils";

const Hall = dynamic(() => import("./hall"), { ssr: false });
const inks = Object.values(COLOR_HEX);
const options = ["Strawberry", "Banana", "Raspberry", "Blackberry"];
const CORRECT = 1;
const pct = (n: number) => `${n * 100}%`;
const move = "transition-transform duration-700 ease-[cubic-bezier(.7,0,.2,1)]";

/** The first screens are one room: it fills, it answers, someone wins. Scrolling moves the evening along. */
export function Show() {
  const root = useRef<HTMLDivElement>(null);
  const still = useReducedMotionPref();
  const [step, setStep] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    const read = () => {
      const { top, height } = root.current!.getBoundingClientRect();
      const screen = root.current!.firstElementChild!.clientHeight;
      const gone = (64 - top) / (height - screen);
      setStep(gone < 0.14 ? 0 : gone < 0.48 ? 1 : gone < 0.76 ? 2 : 3);
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => {
      window.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
    };
  }, []);

  useEffect(() => {
    if (pick === null) return;
    const id = setTimeout(() => setLocked(true), still ? 0 : 1500);
    return () => clearTimeout(id);
  }, [pick, still]);

  const revealed = step >= 2 || (step === 1 && locked);
  const room = useMemo(() => {
    const people = seat(pick);
    const right = people.filter((p) => p.pick === CORRECT && p.id !== "you");
    const you = people.find((p) => p.id === "you")!;
    const top = pick === CORRECT ? [you, ...right.slice(0, 2)] : right.slice(0, 3);
    return { step, people, top, revealed, correct: CORRECT };
  }, [step, pick, revealed]);
  const count = (i: number) => room.people.filter((p) => p.pick === i).length;

  return (
    <div ref={root} className="relative h-[430svh]">
      <div className="sticky top-16 h-[calc(100svh-4rem)] overflow-hidden bg-grape">
        {/* the hero */}
        <div data-copy className={cn("absolute inset-x-0 top-0 px-5 pt-[clamp(1.5rem,4svh,3rem)] sm:px-8 lg:px-12", move, step > 0 && "-translate-y-[120%]")} inert={step > 0}>
          <h1 className="headline text-[clamp(4.2rem,min(14.5vw,25svh),15rem)] leading-[.84] tracking-[-.06em] text-white">
            Ask the <br className="sm:hidden" />whole <br className="hidden sm:block" />room.
          </h1>
          <div className="mt-6 flex max-w-xl flex-wrap items-start gap-3 sideways:absolute sideways:bottom-0 sideways:right-8 sideways:mt-0 sideways:max-w-[26rem] lg:absolute lg:bottom-1 lg:right-12 lg:mt-0 lg:max-w-md">
            <p className="w-full text-lg font-medium leading-snug text-white sideways:hidden">Live quizzes for clubs and classrooms. One question on the wall, an answer from every phone.</p>
            <div className="min-w-56 flex-1"><JoinCode /></div>
            <Button href="/create" size="lg" variant="lime">Create a quiz</Button>
          </div>
        </div>

        {/* four answers, four walls */}
        {options.map((option, i) => {
          const right = i === CORRECT;
          return (
            <button
              key={option}
              type="button"
              inert={step !== 1 || pick !== null}
              onClick={() => setPick(i)}
              className={cn("group absolute bottom-0 top-0 w-1/4 text-left focus-visible:-outline-offset-8", move, step === 0 && "translate-y-[101%]", revealed && !right && "translate-y-[101%]", revealed && right && "z-[1] scale-x-[8]")}
              style={{ left: pct(i / 4), backgroundColor: inks[i], transitionDelay: `${(revealed && right ? 1 : i) * 70}ms` }}
            >
              <span className="absolute inset-0 bg-white opacity-0 transition-opacity group-hover:opacity-20" />
              <span className="sr-only">{option}</span>
            </button>
          );
        })}
        {options.map((option, i) => (
          <div
            key={option}
            aria-hidden="true"
            className={cn("pointer-events-none absolute bottom-0 z-[2] flex w-[calc(25%+2px)] flex-col justify-center border-2 border-b-0 border-ink bg-white px-2 sm:px-5", move, (step === 0 || step === 3 || (revealed && i !== CORRECT)) && "translate-y-[105%]")}
            style={{ left: `calc(${pct(i / 4)} - 1px)`, height: pct(FLOOR), transitionDelay: `${i * 70}ms` }}
          >
            <span className="flex items-baseline justify-between">
              <span className="headline text-[clamp(1.6rem,min(6svh,8vw),3rem)]">{String.fromCharCode(65 + i)}</span>
              {revealed && <span className="headline text-[clamp(1.6rem,min(6svh,8vw),3rem)] tabular-nums">{count(i)}</span>}
            </span>
            <span className="mt-1 font-display text-[clamp(.8rem,min(2.5svh,2vw),1.25rem)] font-bold leading-tight tracking-tight">{option}</span>
          </div>
        ))}

        {/* the verdict, in the colour that won */}
        <p aria-hidden="true" className={cn("headline absolute left-[54%] top-[34%] z-[2] text-[clamp(4rem,min(19vw,40svh),19rem)] leading-[.8] text-ink transition-opacity duration-300", revealed && step < 3 ? "delay-500" : "opacity-0")}>
          {count(CORRECT)}
          <span className="mt-3 block text-[.24em] leading-none tracking-tight">of 36 knew</span>
        </p>

        {/* the podium */}
        <div className={cn("absolute inset-0 z-[3] bg-sun", move, step < 3 && "translate-y-[101%]")} aria-hidden="true">
          {PLACES.map((p, i) => (
            <div key={i} className={cn("absolute bottom-0 border-2 border-b-0 border-ink pt-2 text-center", ["bg-lime", "bg-white", "bg-coral"][i])} style={{ left: pct(p.left), width: `calc(${pct(p.width)} + 2px)`, height: pct(p.height) }}>
              <span className="headline text-[clamp(2.5rem,min(11svh,14vw),6rem)]">{i + 1}</span>
            </div>
          ))}
        </div>

        {/* the wall: what the host's screen says */}
        <div className={cn("absolute inset-x-0 top-0 z-[4] flex h-[25%] items-center border-b-2 border-ink bg-white px-5 sm:px-8 lg:px-12", move, step === 0 && "-translate-y-[105%]")} aria-live="polite" inert={step === 0}>
          <div key={step === 3 ? "win" : revealed ? "told" : "ask"} className="page-enter flex w-full flex-col gap-x-10 gap-y-2 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="headline text-[clamp(2.1rem,min(5.6vw,10svh),5.5rem)]">
              {step === 3 ? "And one very smug winner." : revealed ? "Banana. Really." : "Which of these is a berry?"}
            </h2>
            <p className="max-w-xs text-base font-medium leading-snug text-ink-soft sm:text-lg">
              {step === 3
                ? "Podium for the room. Every answer in a file for you."
                : !revealed
                  ? pick === null ? "Pick a wall. Everyone else already has." : "Locked in. Hold on."
                  : `${pick === null ? "" : pick === CORRECT ? "You got it. " : "You did not get it. "}Strawberries, botanically, are not berries at all.`}
            </p>
          </div>
        </div>

        <Hall room={room} still={still} label="A crowd of quiz players who run to their answers" />
      </div>
      <div id="how-it-works" className="absolute top-[72svh]" />
    </div>
  );
}
