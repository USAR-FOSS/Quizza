"use client";

import { useEffect, useRef } from "react";
import {
  AmbientLight,
  BoxGeometry,
  Color,
  DirectionalLight,
  InstancedMesh,
  MeshLambertMaterial,
  Object3D,
  OrthographicCamera,
  Scene as ThreeScene,
  WebGLRenderer,
} from "three";
import { FLOOR, layout, type Scene } from "@/lib/stage-layout";

const CAPACITY = 1500;
type Block = { x: number; y: number; z: number; vy: number; wait: number; hop: number };

/**
 * The room as printed blocks: one per player in the crowd, one per answer at the reveal.
 * One instanced draw call, so 1,000 blocks cost about the same as ten.
 */
export default function Stage3D({ scene, label }: { scene: Scene; label: string }) {
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(scene);
  const apply = useRef<() => void>(() => {});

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
      return; // no WebGL: the text tallies beside the stage carry the information
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    el.appendChild(renderer.domElement);

    const world = new ThreeScene();
    const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 200);
    camera.position.set(0, 34, 46);
    camera.lookAt(0, FLOOR.height / 3, 0);
    const sun = new DirectionalLight(0xffffff, 2.2);
    sun.position.set(-18, 22, 10);
    world.add(new AmbientLight(0xffffff, 0.95), sun);
    const mesh = new InstancedMesh(new BoxGeometry(0.86, 0.86, 0.86), new MeshLambertMaterial(), CAPACITY);
    mesh.frustumCulled = false;
    mesh.count = 0;
    world.add(mesh);

    const blocks: Block[] = [];
    const dummy = new Object3D();
    const color = new Color();
    let target = layout(latest.current);
    let key = "";
    let changed = 0;
    let answered = 0;

    apply.current = () => {
      const next = latest.current;
      const nextKey = JSON.stringify(next);
      if (nextKey === key) return;
      key = nextKey;
      const modeChanged = next.mode === "bins";
      target = layout(next);
      changed = performance.now();
      const n = Math.min(target.spots.length, CAPACITY);
      for (let i = blocks.length; i < n; i++) {
        const spot = target.spots[i];
        blocks.push({ x: spot.x, z: spot.z, y: FLOOR.height + 4 + Math.random() * 6, vy: 0, wait: Math.random() * 0.5, hop: 0 });
      }
      blocks.length = n;
      if (modeChanged) for (const b of blocks) Object.assign(b, { y: FLOOR.height + 2 + Math.random() * 8, wait: Math.random() * 0.7, vy: 0 });
      if (next.mode === "crowd") {
        for (let i = answered; i < Math.min(next.answered, n); i++) blocks[i].hop = 9;
        answered = next.answered;
      } else answered = 0;
      for (let i = 0; i < n; i++) mesh.setColorAt(i, color.setHex(target.spots[i].color));
      mesh.count = n;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    apply.current();

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      renderer.setSize(w, h);
      const halfW = FLOOR.width / 2 + 1;
      const halfH = Math.max(halfW * (h / w), FLOOR.height * 0.62);
      const widen = halfH / (h / w);
      camera.left = -widen;
      camera.right = widen;
      camera.top = halfH;
      camera.bottom = -halfH;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();

    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const next = latest.current;
      // After the pile has landed, wrong columns fall through the floor.
      const verdict = next.mode === "bins" && next.correct !== null && now - changed > 1800;
      for (let i = 0; i < blocks.length; i++) {
        const b = blocks[i];
        const spot = target.spots[i];
        const ease = 1 - Math.exp(-dt * 8);
        b.x += (spot.x - b.x) * ease;
        b.z += (spot.z - b.z) * ease;
        const lost = verdict && spot.bin !== (next.mode === "bins" ? next.correct : -1);
        if (b.wait > 0) b.wait -= dt;
        else {
          b.vy = b.vy - 60 * dt + b.hop;
          b.hop = 0;
          b.y += b.vy * dt;
          const floor = lost ? -30 : spot.y;
          if (b.y < floor) {
            b.y = floor;
            b.vy = b.vy < -4 ? -b.vy * 0.28 : 0;
          }
        }
        dummy.position.set(b.x, b.y, b.z);
        dummy.scale.setScalar(target.size);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      renderer.render(world, camera);
      frame = requestAnimationFrame(tick);
    });

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      apply.current = () => {};
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={host} role="img" aria-label={label} className="size-full overflow-hidden [&>canvas]:block" />;
}
