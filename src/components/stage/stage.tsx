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

/** The animated floor, or nothing for people who asked for less motion. */
export function Stage({ scene, label, className }: { scene: Scene; label: string; className?: string }) {
  if (useReducedMotionPref()) return null;
  return (
    <div className={className}>
      <Stage3D scene={scene} label={label} />
    </div>
  );
}
