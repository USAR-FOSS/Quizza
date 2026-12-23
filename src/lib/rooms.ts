/**
 * A room is one bright ground colour with the inks that read on it. The same values
 * dress the projector, the phones and the 3D floor.
 */
export type Room = { label: string; ground: string; raised: string; ink: string; soft: string; accent: string };

const base = { raised: "#fffdf8", ink: "#201c35", soft: "#4a4560" };
export const ROOMS = {
  grape: { ...base, label: "Grape", ground: "#d9cdff", accent: "#5b3bcb" },
  coral: { ...base, label: "Coral", ground: "#ffc4d2", accent: "#a3234c" },
  mint: { ...base, label: "Mint", ground: "#aeeed8", accent: "#0c5f48" },
  sky: { ...base, label: "Sky", ground: "#b7e3fc", accent: "#174f8f" },
  sun: { ...base, label: "Sun", ground: "#ffdb85", accent: "#7a3f05" },
  lime: { ...base, label: "Lime", ground: "#d5f48a", accent: "#3f5a10" },
  dusk: { ...base, label: "Dusk", ground: "#ffcdab", accent: "#8f3413" },
  ocean: { ...base, label: "Ocean", ground: "#98e4e8", accent: "#0b566b" },
  study: { ...base, label: "Study", ground: "#f0eee9", accent: "#5b3bcb" },
} satisfies Record<string, Room>;

export const roomFor = (theme: string): Room => ROOMS[theme as keyof typeof ROOMS] ?? ROOMS.grape;
