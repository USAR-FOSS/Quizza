"use client";

/** Short synthesized cues, so there are no audio files to load or license. */
export type Cue = "join" | "lock" | "tick" | "reveal" | "right" | "wrong" | "win";

const notes: Record<Cue, [frequency: number, at: number, length: number][]> = {
  join: [[520, 0, 0.07]],
  lock: [[180, 0, 0.09], [360, 0.05, 0.08]],
  tick: [[880, 0, 0.04]],
  reveal: [[196, 0, 0.5], [294, 0.08, 0.5], [392, 0.16, 0.6]],
  right: [[523, 0, 0.12], [784, 0.1, 0.25]],
  wrong: [[220, 0, 0.18], [165, 0.14, 0.3]],
  win: [[392, 0, 0.15], [523, 0.15, 0.15], [659, 0.3, 0.15], [784, 0.45, 0.6]],
};

let context: AudioContext | null = null;

export function play(cue: Cue) {
  try {
    context ??= new AudioContext();
    void context.resume();
    for (const [frequency, at, length] of notes[cue]) {
      const start = context.currentTime + at;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = "triangle";
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.18, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + length);
      osc.connect(gain).connect(context.destination);
      osc.start(start);
      osc.stop(start + length);
    }
  } catch {
    // no audio device: the screen already says everything
  }
}
