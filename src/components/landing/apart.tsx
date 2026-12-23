"use client";

import { useState } from "react";
import { COLOR_HEX } from "@/lib/quiz-constants";
import { cn } from "@/lib/utils";

const inks = Object.values(COLOR_HEX);

const parts = [
  {
    name: "The clock and the points",
    text: "Seconds and points for this question alone. Turn speed scoring on if faster should count for more.",
    plate: (
      <div className="flex size-full items-center justify-between rounded-[18px] bg-[#ffc23d] px-7">
        <span className="stencil text-7xl">20s</span>
        <span className="stencil text-7xl">100</span>
      </div>
    ),
  },
  {
    name: "The answers",
    text: "Two to eight, in the same colours as the buttons on every phone. Mark one as right, or run it as a poll.",
    plate: (
      <div className="grid size-full grid-cols-2 gap-2 rounded-[18px] bg-white p-3">
        {["Venus", "Mercury", "Mars", "Jupiter"].map((o, i) => (
          <span key={o} className="flex items-center rounded-xl px-3 text-xl font-bold" style={{ background: inks[i] }}>{o}</span>
        ))}
      </div>
    ),
  },
  {
    name: "The picture",
    text: "A photo, a video or a sound clip, shown on the wall and on the phones.",
    plate: (
      <svg viewBox="0 0 300 200" className="size-full rounded-[18px] bg-[#1f1036]">
        <circle cx="-10" cy="100" r="78" fill="#ffcc33" />
        {[[110, 7, "#cbbfe0"], [156, 13, "#ff8a66"], [206, 14, "#6cc4ff"], [252, 10, "#ff8a66"]].map(([x, r, c]) => (
          <g key={x}>
            <circle cx="-10" cy="100" r={Number(x) + 10} fill="none" stroke="#7d63ad" />
            <circle cx={x} cy="100" r={r} fill={String(c)} />
          </g>
        ))}
      </svg>
    ),
  },
  {
    name: "The question",
    text: "Big enough to read from the back wall.",
    plate: (
      <div className="flex size-full items-center rounded-[18px] bg-white p-6">
        <span className="stencil text-5xl">Which planet is closest to the Sun?</span>
      </div>
    ),
  },
  {
    name: "The room",
    text: "Nine colour rooms. The one you pick dresses the big screen and every phone.",
    plate: <div className="size-full rounded-[18px] bg-[#43247a]" />,
  },
];

export function Apart() {
  const [up, setUp] = useState<number | null>(null);
  return (
    <div className="grid items-center gap-8 lg:grid-cols-[1.1fr_1fr]">
      <div className="flex h-[25rem] items-end justify-center overflow-hidden pb-4 sm:h-[38rem] sm:pb-14" aria-hidden="true">
        <div className="scale-[.66] sm:scale-[.98]">
          <div className="plates text-[#1f1036]">
            {parts.map((p, i) => (
              <div
                key={p.name}
                className="plate"
                data-up={up === i}
                style={{ "--z": `${(parts.length - 1 - i) * 104}px` } as React.CSSProperties}
                onPointerEnter={() => setUp(i)}
                onPointerLeave={() => setUp(null)}
              >
                {p.plate}
              </div>
            ))}
          </div>
        </div>
      </div>
      <ul>
        {parts.map((p, i) => (
          <li key={p.name}>
            <button
              type="button"
              aria-pressed={up === i}
              onClick={() => setUp(i)}
              onFocus={() => setUp(i)}
              onPointerEnter={() => setUp(i)}
              className={cn("w-full rounded-2xl px-5 py-4 text-left transition-colors", up === i && "bg-paper")}
            >
              <span className="stencil block text-3xl text-grape">{p.name}</span>
              <span className="mt-1 block text-lg">{p.text}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
