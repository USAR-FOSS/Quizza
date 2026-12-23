"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";
import type { Scene } from "@/lib/stage-layout";

// three.js only downloads on screens that show the stage.
const Stage3D = dynamic(() => import("./stage3d"), { ssr: false });

const query = "(prefers-reduced-motion: reduce)";
const subscribe = (cb: () => void) => {
  const media = window.matchMedia(query);
  media.addEventListener("change", cb);
  return () => media.removeEventListener("change", cb);
};

export function useReducedMotionPref() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => true);
}

/** The same blocks standing still, for people who asked for less motion. */
function Still({ scene, label }: { scene: Scene; label: string }) {
  const groups = scene.mode === "crowd" ? [scene.colors] : scene.bins.map((b) => Array<string>(Math.min(b.count, 60)).fill(b.color));
  return (
    <div role="img" aria-label={label} className="flex size-full items-end justify-around gap-2 overflow-hidden">
      {groups.map((colors, g) => (
        <div key={g} className="flex flex-1 flex-wrap-reverse content-start justify-center gap-1">
          {colors.slice(0, 240).map((color, i) => (
            <span key={i} className="size-4 rounded-sm border border-[#16130f]" style={{ backgroundColor: color }} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** The animated floor, or a still one for people who asked for less motion. */
export function Stage({ scene, label, className }: { scene: Scene; label: string; className?: string }) {
  const still = useReducedMotionPref();
  return (
    <div className={className}>
      {still ? <Still scene={scene} label={label} /> : <Stage3D scene={scene} label={label} />}
    </div>
  );
}
