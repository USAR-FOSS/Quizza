"use client";

import type { Ref } from "react";
import { layout, type Player, type Scene } from "@/lib/stage-layout";

/** Past this many, names would only collide. */
export const TAG_LIMIT = 36;

export function NameTag({ actor, onKick, ref }: { actor: Player; onKick?: (id: string, name: string) => void; ref: Ref<HTMLDivElement> }) {
  return (
    <div
      ref={ref}
      className="group absolute left-0 top-0 flex max-w-40 items-center gap-1 rounded-lg border border-[#201c35] bg-[#ffffff] px-2 py-0.5 text-sm font-bold text-[#201c35] sm:text-base"
    >
      {actor.photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={actor.photo} alt="" className="size-5 rounded-full object-cover" />
      )}
      {actor.say && (
        <span className="absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg border border-[#201c35] bg-[#ffc64d] px-2 py-0.5">
          {actor.say}
        </span>
      )}
      <span className="truncate">{actor.name}</span>
      {actor.note && <span className="tabular-nums font-normal">{actor.note}</span>}
      {onKick && (
        <button
          type="button"
          onClick={() => onKick(actor.id, actor.name!)}
          aria-label={`Remove ${actor.name}`}
          className="w-0 overflow-hidden text-[#6746d9] focus:w-4 group-hover:w-4"
        >
          ×
        </button>
      )}
    </div>
  );
}

/** For screens without WebGL: the same people as flat cards. */
export function Still({ scene, label, onKick }: { scene: Scene; label: string; onKick?: (id: string, name: string) => void }) {
  const { actors } = layout(scene);
  return (
    <div className="absolute inset-0 flex flex-wrap content-end items-end justify-center gap-2 overflow-auto">
      <div role="img" aria-label={label} className="sr-only" />
      {actors.slice(0, 240).map((a) => (
        <div key={a.id} className="flex flex-col items-center gap-1">
          <span className="size-8 rounded-lg border-2 border-[#201c35]" style={{ backgroundColor: a.color }} />
          {a.name && actors.length <= TAG_LIMIT && (
            <span className="text-sm font-bold">
              {a.name}
              {onKick && (
                <button type="button" className="ml-1" onClick={() => onKick(a.id, a.name!)} aria-label={`Remove ${a.name}`}>
                  ×
                </button>
              )}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
