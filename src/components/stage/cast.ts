/** The Quip family: one instanced mesh per part, so 1,000 characters stay a handful of draw calls. */
import {
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  ConeGeometry,
  ExtrudeGeometry,
  InstancedMesh,
  Material,
  MeshBasicMaterial,
  MeshStandardMaterial,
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
