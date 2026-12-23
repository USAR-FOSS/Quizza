"use client";

import { useEffect, useRef, useState } from "react";
import {
  BoxGeometry,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene as ThreeScene,
  ShadowMaterial,
  SpotLight,
  InstancedMesh,
  DoubleSide,
  Vector3,
  WebGLRenderer,
} from "three";
import { layout, VERDICT_MS, type Layout, type Scene } from "@/lib/stage-layout";
import { CAPACITY, makeCast } from "./cast";
import { NameTag, TAG_LIMIT, Still } from "./still";

type Body = { x: number; y: number; z: number; vy: number; wait: number };
const HATS = ["#ffc23d", "#ff6f59", "#38c6a0", "#5aa9ff", "#f2f2f2"];
const CONFETTI = 260;
// Each phase mounts its own stage, so where everyone stood is kept here: they walk on, not drop in again.
const stood = new Map<string, Body>();
const WHITE = new Color(0xffffff);

/** The room as a lit stage: one character per player, platforms for answers and places. */
export default function Stage3D({
  scene,
  label,
  still,
  onKick,
}: {
  scene: Scene;
  label: string;
  still: boolean;
  onKick?: (id: string, name: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const tags = useRef(new Map<string, HTMLElement>());
  const latest = useRef(scene);
  const apply = useRef<() => void>(() => {});
  const [failed, setFailed] = useState(false);
  const shape = layout(scene);
  const named = shape.actors.filter((a) => a.name && (scene.mode !== "podium" || a.pad >= 0));

  useEffect(() => {
    latest.current = scene;
    apply.current();
  });

  useEffect(() => {
    const el = host.current!;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      queueMicrotask(() => setFailed(true));
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.domElement.style.position = "absolute";
    renderer.domElement.style.inset = "0";
    el.prepend(renderer.domElement);

    const world = new ThreeScene();
    const camera = new PerspectiveCamera(26, 1, 0.5, 600);
    const sky = new HemisphereLight(0xffffff, 0x3a2a55, 1.5);
    const sun = new DirectionalLight(0xfff3e0, 2.1);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0005;
    const spot = new SpotLight(0xfff6dd, 0, 0, Math.PI / 9, 0.45, 0);
    const floor = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: 0.32 }));
    floor.receiveShadow = true;
    world.add(sky, sun, sun.target, spot, spot.target, floor);

    const cast = makeCast();
    const parts = [cast.body, cast.fold, cast.feet, cast.hands, ...cast.faces, ...cast.hats];
    world.add(...parts);
    const confetti = new InstancedMesh(new PlaneGeometry(0.16, 0.1), new MeshStandardMaterial({ side: DoubleSide }), CONFETTI);
    confetti.count = 0;
    confetti.frustumCulled = false;
    world.add(confetti);

    const boxGeometry = new BoxGeometry(1, 1, 1);
    let pads: Mesh<BoxGeometry, MeshStandardMaterial>[] = [];
    const bodies = new Map<string, Body>();
    const dummy = new Object3D();
    const limb = new Object3D();
    const color = new Color();
    const point = new Vector3();
    let target: Layout = layout(latest.current);
    let key = "";
    let changed = performance.now();
    let answered = new Set<string>();
    let said = new Set<string>();
    const look = new Vector3();
    const eye = new Vector3();
    let placed = false;
    let visible = true;

    for (let i = 0; i < CONFETTI; i++) confetti.setColorAt(i, color.set(HATS[i % HATS.length]));

    apply.current = () => {
      const next = latest.current;
      const nextKey = JSON.stringify(next);
      if (nextKey === key) return;
      const wasMode = key ? (JSON.parse(key) as Scene).mode : null;
      key = nextKey;
      target = layout(next);
      const now = performance.now();
      if (wasMode !== next.mode) changed = now;
      const fresh = new Set(next.mode === "crowd" ? next.answered : []);
      for (const a of target.actors) {
        const b = bodies.get(a.id);
        if (!b) {
          const was = still ? undefined : stood.get(a.id);
          const fresh = was ? { ...was, vy: 0, wait: 0 } : { x: a.x, z: a.z, y: still ? a.y : a.y + 5 + (a.variant % 40) / 10, vy: 0, wait: still ? 0 : (a.variant % 50) / 100 };
          bodies.set(a.id, fresh);
          stood.set(a.id, fresh);
        } else if (((fresh.has(a.id) && !answered.has(a.id)) || (a.say && !said.has(a.id))) && !still) b.vy = 7;
      }
      answered = fresh;
      said = new Set(target.actors.flatMap((a) => (a.say ? [a.id] : [])));
      const ids = new Set(target.actors.map((a) => a.id));
      for (const id of bodies.keys()) if (!ids.has(id)) bodies.delete(id);
      for (const pad of pads) {
        world.remove(pad);
        pad.material.dispose();
      }
      pads = target.pads.map((p) => {
        const mesh = new Mesh(boxGeometry, new MeshStandardMaterial({ color: p.color, roughness: 0.6 }));
        mesh.scale.set(p.w, p.h, p.d);
        mesh.position.set(p.x, p.y, p.z);
        mesh.castShadow = mesh.receiveShadow = true;
        world.add(mesh);
        return mesh;
      });
      frameShadows();
      if (still) draw(now, 0);
    };

    function frameShadows() {
      const { minX, maxX, minZ, maxZ, maxY } = target.box;
      const cx = (minX + maxX) / 2;
      const cz = (minZ + maxZ) / 2;
      const r = Math.max(maxX - minX, maxZ - minZ, maxY) * 0.75 + 2;
      sun.position.set(cx - r * 0.6, r * 1.4, cz + r * 0.8);
      sun.target.position.set(cx, 0, cz);
      Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: r * 4 });
      sun.shadow.camera.updateProjectionMatrix();
      floor.scale.set(r * 6, 1, r * 6);
      floor.position.set(cx, 0, cz);
    }

    /** Frames the box from a little above; after the verdict it closes in on the winners. */
    function aim(now: number, ease: number) {
      let { minX, maxX, minY, maxY, minZ, maxZ } = target.box;
      const next = latest.current;
      let zoom = 1;
      const since = now - changed;
      const won = next.mode === "bins" && next.correct !== null && since > VERDICT_MS + 500 ? target.pads[next.correct] : undefined;
      if (!still && won) {
        const wide = Math.max(7, won.w + 1.5);
        [minX, maxX] = [won.x - wide / 2, won.x + wide / 2];
        [minZ, maxZ] = [won.z - won.d / 2, won.z + won.d / 2];
        maxY = Math.max(2.5, ...target.actors.filter((a) => a.pad === (next as { correct: number }).correct).map((a) => a.y + 1.6));
        minY = 0;
      }
      const cx = (minX + maxX) / 2;
      if (!still && next.mode === "podium") zoom = since < 2200 ? 1.35 : 0.96;
      const lift = next.mode === "crowd" ? 0.36 : 0.3; // radians above the floor
      const w = maxX - minX + 0.6;
      // Hats, jumps and the nearer rows need more room than the box says.
      const h = ((maxY - minY) * Math.cos(lift) + (maxZ - minZ) * Math.sin(lift)) * 1.16 + 0.8;
      const half = Math.tan((camera.fov * Math.PI) / 360);
      const distance = Math.max(h / 2 / half, w / 2 / (half * camera.aspect)) * zoom + (maxZ - minZ) / 2;
      const cy = (minY + maxY) / 2;
      const cz = (minZ + maxZ) / 2;
      point.set(cx, cy, cz);
      look.lerp(point, ease);
      point.set(cx, cy + Math.sin(lift) * distance, cz + Math.cos(lift) * distance);
      eye.lerp(point, ease);
      camera.position.copy(eye);
      camera.lookAt(look);
    }

    function draw(now: number, dt: number) {
      const next = latest.current;
      const since = now - changed;
      const verdict = next.mode === "bins" && next.correct !== null && (still || since > VERDICT_MS);
      const suspense = next.mode === "bins" && next.correct !== null && !verdict;
      const t = still ? 0 : now / 1000;
      const ease = still || !placed ? 1 : 1 - Math.exp(-dt * 6);
      placed = true;
      aim(now, still ? 1 : 1 - Math.exp(-dt * 2.5) || 1);

      // Lights down for the drum roll, a spot on the answer after it.
      sky.intensity += ((suspense ? 0.55 : 1.5) - sky.intensity) * ease;
      sun.intensity += ((suspense ? 0.6 : 2.1) - sun.intensity) * ease;
      const lit = verdict && next.mode === "bins" ? target.pads[next.correct!] : next.mode === "podium" ? target.pads.find((p) => p.label === "1") : undefined;
      spot.intensity += ((lit ? 2.4 : 0) - spot.intensity) * ease;
      if (lit) {
        spot.position.set(lit.x, 14, lit.z + 7);
        spot.target.position.set(lit.x, 1, lit.z);
      }

      const sinking = verdict && !still ? Math.min(12, ((since - VERDICT_MS) / 1000) ** 2 * 14) : 0;
      pads.forEach((pad, i) => {
        const p = target.pads[i];
        const lost = verdict && next.mode === "bins" && i !== next.correct;
        pad.position.y = lost ? (still ? p.y - 0.35 : p.y - sinking) : p.y;
      });

      let n = 0;
      let feet = 0;
      let hands = 0;
      const faces = [0, 0, 0, 0, 0, 0];
      const hats = [0, 0, 0];
      for (const a of target.actors) {
        const b = bodies.get(a.id);
        if (!b || n >= CAPACITY) continue;
        b.x += (a.x - b.x) * ease;
        b.z += (a.z - b.z) * ease;
        const lost = verdict && next.mode === "bins" && a.pad >= 0 && a.pad !== next.correct;
        const winner = (verdict && next.mode === "bins" && a.pad === next.correct) || (next.mode === "podium" && a.pad === 0);
        const floorY = lost ? (still ? a.y - 0.35 : -14) : a.y;
        if (b.wait > 0) b.wait -= dt;
        else if (!still) {
          b.vy -= 26 * dt;
          b.y += b.vy * dt;
          if (b.y <= floorY) {
            b.y = floorY;
            b.vy = winner && since > 300 ? 3.5 + (a.variant % 20) / 10 : b.vy < -5 ? -b.vy * 0.25 : 0;
          }
        } else b.y = floorY;

        const phase = (a.variant % 628) / 100;
        const bob = still ? 0 : Math.sin(t * (1.6 + (a.variant % 5) / 10) + phase) * 0.035;
        const s = a.size * (0.94 + (a.variant % 7) / 50);
        dummy.position.set(b.x, b.y + (0.62 + bob) * s, b.z);
        dummy.rotation.set(0, Math.sin(phase) * 0.22, still ? Math.sin(phase * 3) * 0.05 : Math.sin(t * 1.3 + phase) * 0.06);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        cast.body.setMatrixAt(n, dummy.matrix);
        cast.body.setColorAt(n, color.set(a.color));
        cast.fold.setMatrixAt(n, dummy.matrix);
        cast.fold.setColorAt(n, color.set(a.color).lerp(WHITE, 0.65));

        const mood = winner ? 4 : lost ? 5 : a.variant % 4;
        const attach = (mesh: InstancedMesh, i: number, x: number, y: number, z: number, roll = 0) => {
          limb.position.set(x, y, z);
          limb.rotation.set(0, 0, roll);
          limb.updateMatrix();
          limb.matrix.premultiply(dummy.matrix);
          mesh.setMatrixAt(i, limb.matrix);
        };
        attach(cast.faces[mood], faces[mood]++, -0.02, -0.03, 0.19);
        for (const side of [-1, 1]) {
          attach(cast.feet, feet, side * 0.22, -0.55 - bob, 0.06);
          cast.feet.setColorAt(feet++, color.set(0x201c35));
          const up = winner || (lost && !still);
          attach(cast.hands, hands, side * 0.56, up ? 0.18 : -0.12, 0, side * (up ? -0.8 : 0.5));
          cast.hands.setColorAt(hands++, color.set(0x201c35));
        }
        const hat = (a.variant >>> 4) % 5; // two in five go bare-headed
        if (hat < 3) {
          const i = hats[hat]++;
          attach(cast.hats[hat], i, hat === 2 ? -0.18 : -0.12, hat === 2 ? 0.56 : 0.48, 0, hat === 0 ? 0.18 : 0);
          cast.hats[hat].setColorAt(i, color.set(HATS[(a.variant >>> 8) % HATS.length]));
        }
        n++;
      }
      cast.body.count = cast.fold.count = n;
      cast.feet.count = feet;
      cast.hands.count = hands;
      cast.faces.forEach((m, i) => (m.count = faces[i]));
      cast.hats.forEach((m, i) => (m.count = hats[i]));
      for (const m of parts) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }

      confetti.count = next.mode === "podium" && !still && since > 1200 ? CONFETTI : 0;
      for (let i = 0; i < confetti.count; i++) {
        const fall = ((since - 1200) / 1000) * (1.6 + (i % 7) / 6) + (i % 53) / 6;
        const { minX, maxX, maxY } = target.box;
        limb.position.set(minX + ((i * 37) % 101) / 101 * (maxX - minX) + Math.sin(fall + i) * 0.3, maxY + 3 - (fall % (maxY + 3)), ((i * 13) % 29) / 8 - 1.5);
        limb.rotation.set(fall * 3 + i, fall * 2, i);
        limb.scale.setScalar(1);
        limb.updateMatrix();
        confetti.setMatrixAt(i, limb.matrix);
      }
      confetti.instanceMatrix.needsUpdate = true;

      renderer.render(world, camera);
      const { clientWidth: w, clientHeight: h } = el;
      for (const a of target.actors) {
        const tag = tags.current.get(a.id);
        const b = bodies.get(a.id);
        if (!tag || !b) continue;
        point.set(b.x, b.y - 0.02, b.z + 0.3).project(camera);
        tag.style.transform = `translate(-50%, 0) translate(${((point.x + 1) / 2) * w}px, ${Math.min(h - 28, ((1 - point.y) / 2) * h)}px)`;
        // Tags on packed platforms would cover each other: past a dozen, only the winners get theirs.
        const packed = next.mode === "bins" && target.actors.length > 12 && !(verdict && a.pad === next.correct);
        tag.style.visibility = b.y > -1 && !packed ? "visible" : "hidden";
      }
    }

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (still) draw(performance.now(), 0);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    const seen = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting));
    seen.observe(el);
    resize();
    apply.current();

    let last = performance.now();
    let frame = 0;
    if (!still)
      frame = requestAnimationFrame(function tick(now) {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (visible) draw(now, dt);
        frame = requestAnimationFrame(tick);
      });

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      seen.disconnect();
      apply.current = () => {};
      for (const m of [...parts, confetti]) {
        m.geometry.dispose();
        (m.material as MeshStandardMaterial).dispose();
        m.dispose();
      }
      cast.textures.forEach((x) => x.dispose());
      for (const pad of pads) pad.material.dispose();
      boxGeometry.dispose();
      floor.geometry.dispose();
      floor.material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [still]);

  if (failed) return <Still scene={scene} label={label} onKick={onKick} />;
  return (
    <div ref={host} className="absolute inset-0 overflow-hidden">
      <div role="img" aria-label={label} className="sr-only" />
      {named.length <= TAG_LIMIT &&
        named.map((a) => (
          <NameTag
            key={a.id}
            actor={a}
            onKick={onKick}
            ref={(node) => {
              if (node) tags.current.set(a.id, node);
              else tags.current.delete(a.id);
            }}
          />
        ))}
    </div>
  );
}
