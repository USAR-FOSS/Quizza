/** Where every block on the floor should stand. Pure so it can be tested without WebGL. */
export const FLOOR = { width: 30, depth: 9, height: 9 };

export type Spot = { x: number; y: number; z: number; color: number };
export type Scene =
  | { mode: "crowd"; colors: string[]; answered: number }
  | { mode: "bins"; colors: string[]; bins: { count: number; color: string }[]; correct: number | null };

export type Layout = { size: number; spots: (Spot & { bin: number })[]; palette: string[] };

const hex = (c: string) => parseInt(c.slice(1), 16);

export function layout(scene: Scene): Layout {
  const total = scene.colors.length;
  if (scene.mode === "crowd") {
    const size = Math.min(1.5, Math.sqrt((FLOOR.width * FLOOR.depth) / Math.max(1, total)) * 0.92);
    const cols = Math.max(1, Math.min(total, Math.floor(FLOOR.width / size)));
    const rows = Math.ceil(total / cols);
    return {
      size,
      palette: scene.colors,
      spots: scene.colors.map((color, i) => ({
        x: ((i % cols) - (cols - 1) / 2) * size * 1.06,
        y: size / 2,
        z: (Math.floor(i / cols) - (rows - 1) / 2) * size * 1.06,
        color: hex(color),
        bin: -1,
      })),
    };
  }

  const k = Math.max(1, scene.bins.length);
  const column = FLOOR.width / k;
  const tallest = Math.max(1, ...scene.bins.map((b) => b.count));
  // Shrink the block until the fullest column fits under the ceiling.
  let size = 1.4;
  const footprint = () => ({ cols: Math.max(1, Math.floor((column * 0.7) / size)), deep: Math.max(1, Math.floor(3 / size)) });
  while (size > 0.15) {
    const { cols, deep } = footprint();
    if (Math.ceil(tallest / (cols * deep)) * size <= FLOOR.height) break;
    size *= 0.92;
  }
  const { cols, deep } = footprint();
  const spots: Layout["spots"] = [];
  scene.bins.forEach((bin, b) => {
    const centre = (b - (k - 1) / 2) * column;
    for (let i = 0; i < bin.count; i++) {
      spots.push({
        x: centre + ((i % cols) - (cols - 1) / 2) * size,
        y: size / 2 + Math.floor(i / (cols * deep)) * size,
        z: ((Math.floor(i / cols) % deep) - (deep - 1) / 2) * size,
        color: hex(bin.color),
        bin: b,
      });
    }
  });
  return { size, spots, palette: [] };
}
