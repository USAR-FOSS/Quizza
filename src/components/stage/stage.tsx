"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, useSyncExternalStore } from "react";
import { VERDICT_MS, type Scene } from "@/lib/stage-layout";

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

/** False while the room is being kept waiting, so text does not give the answer away early. */
export function useVerdict(round: string | null) {
  const still = useReducedMotionPref();
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => {
    if (!round || still) return;
    const id = setTimeout(() => setShown(round), VERDICT_MS);
    return () => clearTimeout(id);
  }, [round, still]);
  return Boolean(round) && (still || shown === round);
}

/** The lit floor. Reduced motion gets the same picture, standing still. */
export function Stage({
  scene,
  label,
  className,
  onKick,
}: {
  scene: Scene;
  label: string;
  className?: string;
  onKick?: (id: string, name: string) => void;
}) {
  const still = useReducedMotionPref();
  return (
    <div className={`soft-edges relative ${className ?? ""}`}>
      <Stage3D scene={scene} label={label} still={still} onKick={onKick} />
    </div>
  );
}
