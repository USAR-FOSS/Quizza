"use client";

import { useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { play, type Cue } from "@/lib/sound";

const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => (listeners.add(cb), () => void listeners.delete(cb));

/** Remembered per device. The projector defaults to sound, phones default to silence. */
export function useSound(role: "host" | "player") {
  const key = `quizza-sound-${role}`;
  const on = useSyncExternalStore(
    subscribe,
    () => (localStorage.getItem(key) ?? (role === "host" ? "on" : "off")) === "on",
    () => false,
  );
  return {
    on,
    cue: (cue: Cue) => {
      if (on) play(cue);
    },
    toggle: () => {
      localStorage.setItem(key, on ? "off" : "on");
      if (!on) play("join");
      listeners.forEach((l) => l());
    },
  };
}

export function SoundToggle({ sound }: { sound: ReturnType<typeof useSound> }) {
  const Icon = sound.on ? Volume2 : VolumeX;
  return (
    <button
      type="button"
      onClick={sound.toggle}
      aria-pressed={sound.on}
      aria-label="Sound"
      className="flex size-11 items-center justify-center rounded-xl border-2 border-edge bg-paper text-ink shadow-pop"
    >
      <Icon className="size-5" />
    </button>
  );
}
