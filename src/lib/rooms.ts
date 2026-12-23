/**
 * A room is one flat ground colour with the inks that read on it. The same five values
 * dress the projector, the phones and the 3D floor.
 */
export type Room = { label: string; ground: string; raised: string; ink: string; soft: string; accent: string };

export const ROOMS = {
  grape: { label: "Purple yam", ground: "#43247a", raised: "#54308f", ink: "#fbf4ff", soft: "#dccdf5", accent: "#ffc23d" },
  coral: { label: "Chili oil", ground: "#a82416", raised: "#8e1c10", ink: "#fff7ee", soft: "#ffe0d6", accent: "#ffd23f" },
  mint: { label: "Pandan leaf", ground: "#155c3b", raised: "#1d7049", ink: "#f4ffe9", soft: "#cdeecf", accent: "#e6f25a" },
  sky: { label: "Open sky", ground: "#8fd0f5", raised: "#b5e0f9", ink: "#0b1f33", soft: "#1f3d59", accent: "#8c1650" },
  sun: { label: "Turmeric", ground: "#f2b705", raised: "#ffd04a", ink: "#1c1305", soft: "#4a3705", accent: "#7a1f0c" },
  lime: { label: "Young lime", ground: "#c4df4a", raised: "#d6ea7c", ink: "#18210a", soft: "#39461c", accent: "#52217d" },
  dusk: { label: "Dusk plum", ground: "#6e2448", raised: "#822f57", ink: "#fff1e6", soft: "#f5d0d8", accent: "#ffb066" },
  ocean: { label: "Deep water", ground: "#0a4f6e", raised: "#10617f", ink: "#eefcff", soft: "#c4e8f0", accent: "#5ff2c2" },
  study: { label: "Study hall", ground: "#e3e8e6", raised: "#f4f6f5", ink: "#14201d", soft: "#45544f", accent: "#14574a" },
} satisfies Record<string, Room>;

export const roomFor = (theme: string): Room => ROOMS[theme as keyof typeof ROOMS] ?? ROOMS.grape;
