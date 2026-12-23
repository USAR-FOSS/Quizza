// #41: with Redis gone, requests must answer in bounded time and limits must still apply.
// Stops and restarts the container you name, so only point it at a Redis of your own.
//   DATABASE_URL=... REDIS_URL=... AUTH_SECRET=... REDIS_CONTAINER=name node scripts/integration/redis-outage.mjs
// Needs a production build. Creates, migrates and drops its own database next to DATABASE_URL.
import { spawn, execFileSync } from "node:child_process";
import { scratchDatabase, seedRoom } from "../lib/seed-room.mjs";

const container = process.env.REDIS_CONTAINER;
if (!container) throw new Error("Set REDIS_CONTAINER");
const port = Number(process.env.FIRST_PORT ?? 3103);
const base = `http://localhost:${port}`;
const scratch = await scratchDatabase();
const { code } = await seedRoom({ databaseUrl: scratch.url, rounds: 1, seconds: 20 });
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], {
  env: { ...process.env, DATABASE_URL: scratch.url, NODE_ENV: "production", REALTIME_DRIVER: "redis", APP_URL: base, QSTASH_TOKEN: "", TRUSTED_PROXY_HOPS: "1" },
  stdio: "ignore",
});
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

async function timed(path, init) {
  const start = Date.now();
  try {
    const res = await fetch(`${base}/api/v1/sessions/${code}${path}`, { ...init, signal: AbortSignal.timeout(15_000) });
    return { status: res.status, ms: Date.now() - start };
  } catch {
    return { status: "no answer", ms: Date.now() - start };
  }
}
const join = (name) =>
  timed("/participants", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "10.9.9.9" }, body: JSON.stringify({ nickname: name }) });

try {
  for (let i = 0; i < 60 && (await timed("", {})).status !== 200; i++) await pause(500);
  console.log("redis up:", await join("before"));
  execFileSync("docker", ["stop", "-t", "1", container]);
  const room = await timed("", {});
  const during = await join("during");
  console.log("redis down: room", room, "join", during);
  execFileSync("docker", ["start", container]);
  await pause(4000);
  const after = await join("after");
  console.log("redis back:", after);
  const ok = room.status === 200 && during.status !== "no answer" && during.ms < 8000 && after.status === 201;
  console.log(ok ? "PASS: bounded during the outage and recovered" : "FAIL");
  process.exitCode = ok ? 0 : 1;
} finally {
  try {
    execFileSync("docker", ["start", container]);
  } catch {}
  server.kill("SIGTERM");
  await pause(500);
  await scratch.drop();
}
