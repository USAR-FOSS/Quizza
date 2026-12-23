// Opt-in check of REVEAL_SCHEDULER=postgres: a round still ends when every process is killed while it
// runs and nobody reconnects, and two processes share the work. Needs a production build and Redis:
//   DATABASE_URL=... REDIS_URL=... AUTH_SECRET=... pnpm test:integration:reveals
import { spawn } from "node:child_process";
import postgres from "postgres";
import { scratchDatabase, seedRoom } from "../lib/seed-room.mjs";

if (!process.env.DATABASE_URL || !process.env.REDIS_URL) throw new Error("Set REDIS_URL and DATABASE_URL");
const port = Number(process.env.FIRST_PORT ?? 3111);
const scratch = await scratchDatabase(process.env.DATABASE_URL);
const sql = postgres(scratch.url, { max: 1 });
const { code, hostToken, sessionId } = await seedRoom({ databaseUrl: scratch.url, rounds: 2, seconds: 6 });
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const children = [];

async function launch(at) {
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(at)], {
    env: { ...process.env, DATABASE_URL: scratch.url, NODE_ENV: "production", REALTIME_DRIVER: "redis",
      APP_URL: `http://localhost:${at}`, QSTASH_TOKEN: "", REVEAL_SCHEDULER: "postgres" },
    stdio: "ignore",
  });
  children.push(child);
  // A page that never reads the room: reading it would settle the round by itself.
  for (let i = 0; i < 100; i++) {
    if (await fetch(`http://localhost:${at}/login`).then((r) => r.ok, () => false)) return child;
    await pause(300);
  }
  throw new Error(`App did not start on ${at}`);
}
async function control(at, action) {
  const res = await fetch(`http://localhost:${at}/api/v1/sessions/${code}/control`, {
    method: "POST", body: JSON.stringify({ action }),
    headers: { "content-type": "application/json", authorization: `Bearer ${hostToken}` },
  });
  if (!res.ok) throw new Error(`${action}: ${res.status} ${await res.text()}`);
}
const room = async () => (await sql`select revealed, question_started_at from sessions where id = ${sessionId}`)[0];
const jobs = async () => (await sql`select count(*)::int as n from reveal_jobs`)[0].n;
async function until(check, ms, message) {
  for (const end = Date.now() + ms; Date.now() < end; await pause(100)) if (await check()) return;
  throw new Error(message);
}

try {
  const first = await launch(port);
  await control(port, "start");
  first.kill("SIGKILL");
  await pause(7000);
  if ((await room()).revealed || (await jobs()) !== 1) throw new Error("the round ended with no process running");
  await Promise.all([launch(port), launch(port + 1)]);
  await until(async () => (await room()).revealed && (await jobs()) === 0, 5000, "the overdue round was not revealed after the restart");

  await control(port + 1, "next");
  const due = (await room()).question_started_at.getTime() + 6000;
  await until(async () => (await room()).revealed && (await jobs()) === 0, 12_000, "the second round was not revealed");
  if (Date.now() < due) throw new Error("the second round was revealed early");
  console.log(`PASS: an overdue round is revealed after every process was killed, and two processes reveal the next one ${Date.now() - due} ms after its deadline`);
} finally {
  for (const child of children) child.kill("SIGKILL");
  await sql.end();
  await scratch.drop();
}
