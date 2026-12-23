"use client";

import { useEffect, useRef } from "react";
import { BackSide, DirectionalLight, HemisphereLight, InstancedMesh, MeshBasicMaterial, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from "three";
import { CAPACITY, castParts, DROPPED, HAPPY, makeCast, poseCast, type Pose } from "@/components/stage/cast";
import { FLOOR, PLACES, type Room } from "@/components/landing/room";

type Body = { x: number; y: number; z: number; size: number; vy: number; wait: number };
type Spot = { x: number; y: number; z: number; size: number; mood?: number; up?: boolean };

/** World size of the frame at z = 0; the bottom edge is y = 0 so CSS percentages and characters agree. */
const frameOf = (w: number, h: number) => {
  const W = w < 640 ? 5.4 : w < 1000 ? 8 : 10.5;
  return { W, H: (W * h) / w };
};

/** Shoulder to shoulder, wider than the frame, the nearest row cut by its bottom edge. */
function crowd(count: number, W: number, size: number, y0: number, z0: number): Spot[] {
  const per = Math.ceil(W / (size * 1.08)) + 1;
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / per);
    return {
      x: ((i % per) - (per - 1) / 2 + (row % 2) / 2 - 0.25) * size * 1.08 + Math.sin(i * 7) * 0.08,
      y: y0 + row * size * 0.6 + Math.sin(i * 3) * 0.06,
      z: z0 - row * 0.7,
      size,
    };
  });
}

function spots(room: Room, W: number, H: number, clear: number): Spot[] {
  const { people, step } = room;
  if (step === 0) {
    const size = Math.min(1.2, W < 6 ? 1.05 : H * 0.2);
    const seats = crowd(people.length, W, size, 0, 0.5);
    // The back row stops where the words end; only hats may reach into them.
    const top = Math.max(...seats.map((s) => s.y)) + size;
    const y0 = Math.min(-0.42 * size, clear - top);
    return seats.map((s) => ({ ...s, y: s.y + y0 }));
  }
  if (step === 3) {
    const rest = people.filter((p) => !room.top.includes(p));
    const size = Math.min(0.72, H * 0.13);
    const seats = crowd(rest.length, W, size, -0.42 * size, 1.6);
    return people.map((p) => {
      const place = room.top.indexOf(p);
      if (place < 0) return { ...seats[rest.indexOf(p)], up: true };
      const { left, width, height } = PLACES[place];
      return { x: (left + width / 2 - 0.5) * W, y: height * H, z: 0, size: Math.min(width * W * 0.72, H * 0.19), mood: HAPPY, up: true };
    });
  }
  // The answers: people stand on each other, so the piles are the bar chart.
  const per = W < 6 ? 2 : 4;
  const tallest = Math.ceil(Math.max(...[0, 1, 2, 3].map((c) => people.filter((p) => p.pick === c).length)) / per);
  const size = Math.min((W / 4 / per) * 0.92, (H * 0.5) / tallest);
  const seen = [0, 0, 0, 0];
  return people.map((p) => {
    if (p.pick === null) return { x: 0, y: H * 1.3, z: 0, size };
    const n = seen[p.pick]++;
    const right = room.revealed && p.pick === room.correct;
    const lost = room.revealed && !right;
    return {
      x: ((p.pick + 0.5) / 4 - 0.5) * W + ((n % per) - (per - 1) / 2) * size * 1.02,
      y: lost ? -H * 0.6 : FLOOR * H + Math.floor(n / per) * size * 1.0,
      z: -0.02 * n,
      size,
      mood: right ? HAPPY : lost ? DROPPED : undefined,
      up: right || lost,
    };
  });
}

/** One crowd for the whole show. It runs to wherever the page needs it next. */
export default function Hall({ room, still, label }: { room: Room; still: boolean; label: string }) {
  const host = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLSpanElement>(null);
  const latest = useRef(room);
  const moved = useRef<() => void>(() => {});

  useEffect(() => {
    latest.current = room;
    moved.current();
  }, [room]);

  useEffect(() => {
    const el = host.current!;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return; // The colours, labels and counts tell the same story without the crowd.
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
    el.prepend(renderer.domElement);
    const world = new Scene();
    const camera = new PerspectiveCamera(24, 1, 0.5, 200);
    const sun = new DirectionalLight(0xfffaf0, 2);
    sun.position.set(-4, 8, 9);
    const cast = makeCast();
    // The ink outline the rest of quizza has: the same body, a little larger, seen from behind.
    const outline = new InstancedMesh(cast.body.geometry.clone().scale(1.075, 1.075, 1.1), new MeshBasicMaterial({ color: 0x201c35, side: BackSide }), CAPACITY);
    outline.instanceMatrix = cast.body.instanceMatrix;
    outline.frustumCulled = false;
    world.add(new HemisphereLight(0xffffff, 0xcfc4ee, 2.6), sun, outline, ...castParts(cast));

    const bodies = new Map<string, Body>();
    const at = new Vector3();
    const mouse = { x: 0, on: false };
    let size = { W: 1, H: 1, clear: 1 };
    let goal: Spot[] = [];
    let step = -1;
    let visible = true;

    moved.current = () => {
      const now = latest.current;
      goal = spots(now, size.W, size.H, size.clear);
      now.people.forEach((p, i) => {
        const g = goal[i];
        const b = bodies.get(p.id);
        if (!b || still) bodies.set(p.id, { ...g, y: still || g.y > size.H ? g.y : -2 * g.size, vy: 0, wait: still ? 0 : (p.variant % 70) / 100 });
        else if (step !== now.step && g.y > -1) {
          b.vy = 3 + (p.variant % 30) / 10;
          b.wait = (p.variant % 25) / 100;
        }
        // A late answer drops in from above its own pile.
        if (b && b.y > size.H && g.y < size.H) Object.assign(b, { x: g.x, vy: 0, wait: 0 });
      });
      step = now.step;
      if (still) draw(0, 0);
    };

    function draw(now: number, dt: number) {
      const ease = 1 - Math.exp(-dt * 5.5);
      const poses: Pose[] = [];
      latest.current.people.forEach((p, i) => {
        const g = goal[i];
        const b = bodies.get(p.id);
        if (!g || !b) return;
        if (b.wait > 0) b.wait -= dt;
        else if (!still) {
          b.x += (g.x - b.x) * ease;
          b.z += (g.z - b.z) * ease;
          b.size += (g.size - b.size) * ease;
          b.vy -= 24 * dt;
          b.y += b.vy * dt;
          if (b.y < g.y) {
            b.y += (g.y - b.y) * Math.min(1, dt * 14);
            b.vy = g.mood === HAPPY && p.variant % 3 === 0 ? 2.6 + (p.variant % 10) / 8 : b.vy < -5 ? -b.vy * 0.22 : 0;
          }
        }
        const turn = mouse.on ? Math.max(-0.55, Math.min(0.55, (mouse.x - b.x) * 0.16)) : 0;
        poses.push({ ...b, color: p.color, variant: p.variant, mood: g.mood ?? p.variant % 4, armsUp: Boolean(g.up), turn });
        if (p.id === "you" && tag.current) {
          at.set(b.x, b.y, b.z + 0.3).project(camera);
          tag.current.style.transform = `translate(-50%, -30%) translate(${((at.x + 1) / 2) * el.clientWidth}px, ${((1 - at.y) / 2) * el.clientHeight}px)`;
          tag.current.style.opacity = b.y > size.H || b.y < -0.2 ? "0" : "1";
        }
      });
      poseCast(cast, poses, still ? null : now / 1000);
      outline.count = cast.body.count;
      renderer.render(world, camera);
    }

    const resize = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      const words = el.parentElement!.querySelector<HTMLElement>("[data-copy]")!;
      const { W, H } = frameOf(w, h);
      size = { W, H, clear: (1 - (words.offsetTop + words.offsetHeight) / h) * H };
      camera.aspect = w / h;
      camera.position.set(0, size.H / 2, size.H / 2 / Math.tan((camera.fov * Math.PI) / 360));
      camera.updateProjectionMatrix();
      moved.current();
    });
    resize.observe(el);
    const seen = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    seen.observe(el);

    // Run the pointer through the crowd and they hop.
    const point = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      mouse.x = ((e.clientX - r.left) / r.width - 0.5) * size.W;
      mouse.on = e.pointerType === "mouse";
      const y = (1 - (e.clientY - r.top) / r.height) * size.H;
      if (still || latest.current.step !== 0) return;
      for (const b of bodies.values()) if (Math.abs(b.x - mouse.x) < b.size * 0.4 && Math.abs(b.y + b.size * 0.6 - y) < b.size * 0.5 && Math.abs(b.vy) < 0.6) b.vy = 5;
    };
    window.addEventListener("pointermove", point, { passive: true });

    let last = performance.now();
    let frame = 0;
    if (!still)
      frame = requestAnimationFrame(function tick(now) {
        if (visible) draw(now, Math.min(0.05, (now - last) / 1000));
        last = now;
        frame = requestAnimationFrame(tick);
      });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", point);
      resize.disconnect();
      seen.disconnect();
      moved.current = () => {};
      for (const m of [outline, ...castParts(cast)]) {
        m.geometry.dispose();
        (m.material as MeshBasicMaterial).dispose();
        m.dispose();
      }
      cast.textures.forEach((x) => x.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [still]);

  return (
    <div ref={host} role="img" aria-label={label} className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      <span ref={tag} aria-hidden="true" className="absolute left-0 top-0 rounded-lg border-2 border-ink bg-white px-2 text-sm font-bold opacity-0">You</span>
    </div>
  );
}
