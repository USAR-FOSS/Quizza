/** Where every character and platform stands. Pure, so it can be tested without WebGL. */
export type Player = { id: string; name?: string; color: string; note?: string; photo?: string | null; say?: string };
export type Scene =
  | { mode: "crowd"; players: Player[]; answered?: string[] }
  | { mode: "bins"; players: (Player & { pad: number | null })[]; pads: { label: string; color: string }[]; correct: number | null }
  | { mode: "podium"; top: Player[]; rest: Player[] };

export type Actor = Player & { x: number; y: number; z: number; pad: number; size: number; variant: number };
export type Pad = { x: number; y: number; z: number; w: number; h: number; d: number; color: string; label: string };
export type Layout = {
  actors: Actor[];
  pads: Pad[];
  box: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number };
};

/** Suspense between the piles forming and the wrong ones dropping. */
export const VERDICT_MS = 2400;

const HEIGHT = 1.35; // a character, hat included
const RAKE = 0.42; // each row back stands this much higher, so faces stay visible

export function seedOf(id: string) {
  let n = 2166136261;
  for (let i = 0; i < id.length; i++) n = Math.imul(n ^ id.charCodeAt(i), 16777619);
  return n >>> 0;
}

/** A raked block of people centred on (cx, z0); row 0 is the front. */
function block(players: Player[], cx: number, cols: number, z0: number, y0: number, pad: number, gap: number, size = 1): Actor[] {
  const rows = Math.ceil(players.length / cols);
  return players.map((p, i) => {
    const row = Math.floor(i / cols);
    const inRow = row === rows - 1 ? players.length - row * cols : cols;
    return {
      ...p,
      pad,
      size,
      variant: seedOf(p.id),
      x: cx + ((i % cols) - (inRow - 1) / 2) * gap * size,
      y: y0 + row * RAKE * size,
      z: z0 - row * gap * 0.9 * size,
    };
  });
}

function bounds(actors: Actor[], pads: Pad[]): Layout["box"] {
  const box = { minX: -2.5, maxX: 2.5, minY: 0, maxY: HEIGHT, minZ: -1, maxZ: 1 };
  const grow = (x0: number, x1: number, y1: number, z0: number, z1: number) => {
    box.minX = Math.min(box.minX, x0);
    box.maxX = Math.max(box.maxX, x1);
    box.maxY = Math.max(box.maxY, y1);
    box.minZ = Math.min(box.minZ, z0);
    box.maxZ = Math.max(box.maxZ, z1);
  };
  for (const a of actors) grow(a.x - 0.7 * a.size, a.x + 0.7 * a.size, a.y + HEIGHT * a.size, a.z - 0.5, a.z + 0.5);
  for (const p of pads) grow(p.x - p.w / 2, p.x + p.w / 2, p.y + p.h / 2, p.z - p.d / 2, p.z + p.d / 2);
  return box;
}

export function layout(scene: Scene): Layout {
  let actors: Actor[] = [];
  const pads: Pad[] = [];

  if (scene.mode === "crowd") {
    const n = scene.players.length;
    const cols = Math.max(1, Math.min(n, Math.ceil(Math.sqrt(n * 3.2))));
    const rows = Math.ceil(n / cols);
    actors = block(scene.players, 0, cols, ((rows - 1) * 1.35) / 2, 0, -1, n <= 48 ? 1.55 : 1.2);
  } else if (scene.mode === "bins") {
    const groups = scene.pads.map((_, i) => scene.players.filter((p) => p.pad === i));
    const most = Math.max(1, ...groups.map((g) => g.length));
    const few = scene.players.length <= 48; // room for name tags
    const cols = Math.max(2, Math.ceil(Math.sqrt(most * (few ? 2.5 : 1.4))));
    const gap = few ? 1.7 : 1.25;
    const w = cols * gap + 0.5;
    const rows = Math.max(1, Math.ceil(most / cols));
    scene.pads.forEach((pad, i) => {
      const x = (i - (scene.pads.length - 1) / 2) * (w + 0.7);
      const d = rows * gap * 0.9 + 0.5;
      pads.push({ x, y: 0.25, z: (1 - rows) * gap * 0.45, w, h: 0.5, d, color: pad.color, label: pad.label });
      actors.push(...block(groups[i], x, cols, 0, 0.5, i, gap));
    });
    // Whoever did not answer waits on the floor in front of the platforms.
    const idle = scene.players.filter((p) => p.pad === null);
    const wide = Math.max(6, Math.ceil(Math.sqrt(idle.length * 8)));
    actors.push(...block(idle, 0, wide, 1.6 + Math.ceil(idle.length / wide) * 0.8, 0, -1, 1.1, 0.8));
  } else {
    const [first, second, third] = scene.top;
    const places = [second, first, third].filter(Boolean);
    places.forEach((p, i) => {
      const rank = scene.top.indexOf(p);
      const h = [1.7, 1.1, 0.7][rank];
      const x = (i - (places.length - 1) / 2) * 3.2;
      pads.push({ x, y: h / 2, z: 0, w: 2.8, h, d: 2, color: p.color, label: String(rank + 1) });
      actors.push({ ...p, pad: rank, size: rank === 0 ? 1.7 : 1.35, variant: seedOf(p.id), x, y: h, z: 0 });
    });
    const cols = Math.max(8, Math.ceil(Math.sqrt(scene.rest.length * 6)));
    const rows = Math.ceil(scene.rest.length / cols);
    actors.push(
      ...scene.rest.map((p, i) => ({
        ...p,
        pad: -1,
        size: 0.6,
        variant: seedOf(p.id),
        x: ((i % cols) - (cols - 1) / 2) * Math.min(0.8, 16 / cols),
        y: 0,
        z: 2.2 + (Math.floor(i / cols) / Math.max(1, rows)) * 3,
      })),
    );
  }

  return { actors, pads, box: bounds(actors, pads) };
}
