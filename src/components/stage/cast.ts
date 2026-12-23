/** The Quip family: one instanced mesh per part, so 1,000 characters stay a handful of draw calls. */
import {
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  Color,
  ConeGeometry,
  ExtrudeGeometry,
  InstancedMesh,
  Material,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
} from "three";

export const CAPACITY = 1500;
const INK = "#201c35";

function card() {
  const r = 0.2;
  const s = new Shape();
  s.moveTo(-0.45 + r, -0.45);
  s.lineTo(0.45 - r, -0.45).quadraticCurveTo(0.45, -0.45, 0.45, -0.45 + r);
  s.lineTo(0.45, 0.2).lineTo(0.2, 0.45); // the folded corner
  s.lineTo(-0.45 + r, 0.45).quadraticCurveTo(-0.45, 0.45, -0.45, 0.45 - r);
  s.lineTo(-0.45, -0.45 + r).quadraticCurveTo(-0.45, -0.45, -0.45 + r, -0.45);
  return new ExtrudeGeometry(s, { depth: 0.24, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2, curveSegments: 3 }).translate(0, 0, -0.12);
}

function fold() {
  const s = new Shape();
  s.moveTo(0.2, 0.45).lineTo(0.45, 0.2).lineTo(0.24, 0.2).quadraticCurveTo(0.2, 0.2, 0.2, 0.24);
  return new ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false }).translate(0, 0, 0.18);
}

/** Faces 0-3 are personalities; 4 cheers, 5 has just been dropped. */
function face(kind: number) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 96;
  const g = c.getContext("2d")!;
  g.fillStyle = g.strokeStyle = INK;
  g.lineWidth = 6;
  g.lineCap = "round";
  const oval = (x: number, y: number, rx: number, ry: number) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
  };
  const arc = (x: number, y: number, r: number, from: number, to: number) => {
    g.beginPath();
    g.arc(x, y, r, from * Math.PI, to * Math.PI);
    g.stroke();
  };
  if (kind === 4) {
    arc(38, 38, 11, 1.1, 1.9);
    arc(90, 38, 11, 1.1, 1.9);
  } else if (kind === 2) {
    arc(38, 34, 10, 0.1, 0.9);
    oval(90, 34, 8, 12);
  } else {
    const ry = kind === 1 ? 8 : kind === 5 ? 6 : 13;
    oval(38, 34, 8, ry);
    oval(90, 34, 8, ry);
  }
  if (kind === 5) arc(64, 84, 14, 1.15, 1.85);
  else if (kind === 4) {
    g.beginPath();
    g.arc(64, 58, 20, 0, Math.PI);
    g.fill();
  } else if (kind === 3) oval(64, 68, 8, 10);
  else if (kind === 1) {
    g.beginPath();
    g.moveTo(52, 66);
    g.lineTo(76, 66);
    g.stroke();
  } else arc(64, 54, 17, 0.15, 0.85);
  g.fillStyle = "rgba(242, 110, 135, 0.6)";
  oval(16, 58, 11, 8);
  oval(112, 58, 11, 8);
  const texture = new CanvasTexture(c);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function makeCast() {
  const solid = () => new MeshStandardMaterial({ roughness: 0.48, metalness: 0.02 });
  const part = (geometry: BufferGeometry, material: Material, capacity = CAPACITY) => {
    const mesh = new InstancedMesh(geometry, material, capacity);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    return mesh;
  };
  const textures = [0, 1, 2, 3, 4, 5].map(face);
  return {
    body: part(card(), solid()),
    fold: part(fold(), solid()),
    feet: part(new SphereGeometry(0.13, 8, 6).scale(1, 0.7, 1.35), solid(), CAPACITY * 2),
    hands: part(new CapsuleGeometry(0.065, 0.16, 2, 6), solid(), CAPACITY * 2),
    faces: textures.map((map) => part(new PlaneGeometry(0.66, 0.5), new MeshBasicMaterial({ map, transparent: true, alphaTest: 0.3 }))),
    hats: [
      part(new ConeGeometry(0.17, 0.38, 10).translate(0, 0.19, 0), solid()), // party hat
      part(new SphereGeometry(0.2, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.3, 0.8, 1.1), solid()), // cap
      part(new TorusGeometry(0.11, 0.045, 6, 12), solid()), // loop
    ],
    textures,
  };
}

const HATS = ["#ffc64d", "#ff6f59", "#38c6a0", "#5aa9ff", "#f2f2f2"];
export const HAPPY = 4;
export const DROPPED = 5;
/** Where one character is this frame. Moods 0-3 are personalities; see HAPPY and DROPPED. */
export type Pose = { x: number; y: number; z: number; size: number; color: string; variant: number; mood: number; armsUp: boolean; turn?: number };

const dummy = new Object3D();
const limb = new Object3D();
const color = new Color();
const white = new Color(0xffffff);
const ink = new Color(0x201c35);

/** Writes every character into the instanced meshes. `t` is null for a picture that stands still. */
export function poseCast(cast: ReturnType<typeof makeCast>, poses: Pose[], t: number | null) {
  let n = 0;
  let feet = 0;
  let hands = 0;
  const faces = [0, 0, 0, 0, 0, 0];
  const hats = [0, 0, 0];
  const attach = (mesh: InstancedMesh, i: number, x: number, y: number, z: number, roll = 0) => {
    limb.position.set(x, y, z);
    limb.rotation.set(0, 0, roll);
    limb.updateMatrix();
    limb.matrix.premultiply(dummy.matrix);
    mesh.setMatrixAt(i, limb.matrix);
  };
  for (const p of poses.slice(0, CAPACITY)) {
    const phase = (p.variant % 628) / 100;
    const bob = t === null ? 0 : Math.sin(t * (1.6 + (p.variant % 5) / 10) + phase) * 0.035;
    const s = p.size * (0.94 + (p.variant % 7) / 50);
    dummy.position.set(p.x, p.y + (0.62 + bob) * s, p.z);
    dummy.rotation.set(0, Math.sin(phase) * 0.22 + (p.turn ?? 0), t === null ? Math.sin(phase * 3) * 0.05 : Math.sin(t * 1.3 + phase) * 0.06);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    cast.body.setMatrixAt(n, dummy.matrix);
    cast.body.setColorAt(n, color.set(p.color));
    cast.fold.setMatrixAt(n, dummy.matrix);
    cast.fold.setColorAt(n, color.set(p.color).lerp(white, 0.65));
    attach(cast.faces[p.mood], faces[p.mood]++, -0.02, -0.03, 0.19);
    for (const side of [-1, 1]) {
      attach(cast.feet, feet, side * 0.22, -0.55 - bob, 0.06);
      cast.feet.setColorAt(feet++, ink);
      attach(cast.hands, hands, side * 0.56, p.armsUp ? 0.18 : -0.12, 0, side * (p.armsUp ? -0.8 : 0.5));
      cast.hands.setColorAt(hands++, ink);
    }
    const hat = (p.variant >>> 4) % 5; // two in five go bare-headed
    if (hat < 3) {
      const i = hats[hat]++;
      attach(cast.hats[hat], i, hat === 2 ? -0.18 : -0.12, hat === 2 ? 0.56 : 0.48, 0, hat === 0 ? 0.18 : 0);
      cast.hats[hat].setColorAt(i, color.set(HATS[(p.variant >>> 8) % HATS.length]));
    }
    n++;
  }
  cast.body.count = cast.fold.count = n;
  cast.feet.count = feet;
  cast.hands.count = hands;
  cast.faces.forEach((m, i) => (m.count = faces[i]));
  cast.hats.forEach((m, i) => (m.count = hats[i]));
  for (const m of castParts(cast)) {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
}

export const castParts = (cast: ReturnType<typeof makeCast>) => [cast.body, cast.fold, cast.feet, cast.hands, ...cast.faces, ...cast.hats];
