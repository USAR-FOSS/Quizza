// Live-room load test with no extra tools. Needs the server, its database and nothing else.
//   DATABASE_URL=... BASE_URL=http://127.0.0.1:3100 PLAYERS=200 ROOMS=1 SERVER_PID=123 node scripts/load/node-load.mjs
// Start the server with TRUSTED_PROXY_HOPS=1 so each simulated player has its own address,
// as real players do (otherwise the per-address limits answer 429).
import http from "node:http";
import { readFileSync, writeFileSync } from "node:fs";
import { seedRoom } from "../lib/seed-room.mjs";

const base = new URL(process.env.BASE_URL ?? "http://127.0.0.1:3100");
const players = Number(process.env.PLAYERS ?? 50);
const rooms = Number(process.env.ROOMS ?? 1);
const offset = Number(process.env.ROOM_OFFSET ?? 0); // lets several generator processes share a test
const rounds = Number(process.env.ROUNDS ?? 3);
const pid = process.env.SERVER_PID;
const agent = new http.Agent({ keepAlive: true, maxSockets: 256 });
const metrics = { join: [], answer: [], question: [], reveal: [] };
const errors = {};
let bytes = 0;
let peakRss = 0;
const rss = [];

const fail = (what) => (errors[what] = (errors[what] ?? 0) + 1);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const address = (n) => `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}`;

function post(path, body, headers = {}) {
  const data = JSON.stringify(body);
  return new Promise((resolve) => {
    const req = http.request(
      new URL(path, base),
      { method: "POST", agent, headers: { "content-type": "application/json", "content-length": Buffer.byteLength(data), ...headers } },
      (res) => {
        let text = "";
        res.on("data", (c) => (text += c));
        res.on("end", () => resolve({ status: res.statusCode, text }));
      },
    );
    req.on("error", () => resolve({ status: 0, text: "" }));
    req.setTimeout(60_000, () => req.destroy());
    req.end(data);
  });
}

/** An SSE connection that reports phase changes without parsing every payload. */
function listen(path, n, onPhase) {
  return new Promise((resolve) => {
    const req = http.get(new URL(path, base), { agent: false, headers: { "x-forwarded-for": address(n) } }, (res) => {
      if (res.statusCode !== 200) {
        fail(`stream ${res.statusCode}`);
        res.resume();
        return resolve(req);
      }
      let chunks = [];
      let first = true;
      res.on("data", (chunk) => {
        bytes += chunk.length;
        chunks.push(chunk);
        if (!chunk.toString("latin1").endsWith("\n\n")) return;
        const text = Buffer.concat(chunks).toString("utf8");
        chunks = [];
        for (const frame of text.split("\n\n")) {
          if (!frame.startsWith("data: ")) continue;
          const phase = /"phase":"(\w+)"/.exec(frame)?.[1];
          if (phase) onPhase(phase, frame);
          if (first) {
            first = false;
            resolve(req);
          }
        }
      });
      res.on("error", () => fail("stream broke"));
    });
    req.on("error", () => (fail("stream connect"), resolve(req)));
  });
}

async function pool(items, size, work) {
  let i = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (i < items.length) await work(items[i++]);
  }));
}

async function runRoom(r) {
  const room = await seedRoom({ rounds, seconds: 60 });
  const path = `/api/v1/sessions/${room.code}`;
  const state = { phase: "lobby", question: null, seen: new Set(), since: 0 };
  const waiters = [];
  const reached = (phase, index) => {
    state.want = `${phase}:${index}`;
    state.count = 0;
    state.seen = new Set();
    return new Promise((resolve) => waiters.push(resolve));
  };
  const onPhase = (who) => (phase, frame) => {
    if (!state.want?.startsWith(`${phase}:`)) return;
    const index = Number(/"index":(\d+)/.exec(frame)?.[1] ?? -1);
    if (state.want !== `${phase}:${index}` || state.seen.has(who)) return;
    state.seen.add(who);
    metrics[phase === "question" ? "question" : "reveal"].push(performance.now() - state.since);
    if (phase === "question") state.question ??= JSON.parse(frame.slice(6)).question;
    if (state.seen.size === state.total) waiters.shift()?.();
  };

  const ids = Array.from({ length: players }, (_, i) => (r + offset) * 100_000 + i + 1);
  const joined = [];
  await pool(ids, 50, async (n) => {
    const t = performance.now();
    const res = await post(`${path}/participants`, { nickname: `Load ${n}` }, { "x-forwarded-for": address(n) });
    metrics.join.push(performance.now() - t);
    if (res.status !== 201) return fail(`join ${res.status}`);
    joined.push({ n, token: JSON.parse(res.text).clientToken });
  });
  const streams = [await listen(`${path}/stream?host=${room.hostToken}`, (r + offset) * 100_000, () => {})];
  await pool(joined, 100, async (p) => streams.push(await listen(`${path}/stream?player=${p.token}`, p.n, onPhase(p.n))));
  state.total = joined.length;

  const control = (action) => post(`${path}/control`, { action }, { authorization: `Bearer ${room.hostToken}` });
  const within = (promise, what) => {
    let timer;
    const late = new Promise((done) => (timer = setTimeout(() => done(fail(`${what} not seen by all`)), 30_000)));
    return Promise.race([promise, late]).finally(() => clearTimeout(timer));
  };

  for (let round = 0; round < rounds; round++) {
    await sleep(1000);
    state.question = null;
    const questionSeen = reached("question", round);
    state.since = performance.now();
    const started = await control(round === 0 ? "start" : "next");
    if (started.status !== 200) fail(`control ${started.status}`);
    await within(questionSeen, "question");
    const q = state.question;
    if (!q) break;
    waiters.length = 0;
    // Listen before answering in case the reveal arrives early.
    const revealSeen = reached("reveal", round);
    await Promise.all(joined.map(async (p, i) => {
      // Everyone answers inside five seconds, the worst realistic burst.
      await sleep(Math.random() * 5000);
      const t = (state.since = performance.now());
      const res = await post(`${path}/answers`, { questionId: q.id, clientToken: p.token, optionId: q.options[i % 4].id }, { "x-forwarded-for": address(p.n) });
      metrics.answer.push(performance.now() - t);
      if (res.status !== 200) fail(`answer ${res.status}`);
    }));
    await sleep(500);
    if (state.seen.size < state.total) {
      if (!state.seen.size) state.since = performance.now();
      const revealed = await control("stop_timer");
      if (revealed.status !== 200) fail(`reveal ${revealed.status}`);
    }
    await within(revealSeen, "reveal");
    waiters.length = 0;
  }
  return streams;
}

const sample = setInterval(() => {
  if (!pid) return;
  try {
    const mb = Math.round(Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, "utf8"))[1]) / 1024);
    peakRss = Math.max(peakRss, mb);
    rss.push(mb);
  } catch {}
}, 500);

const began = performance.now();
const streams = (await Promise.all(Array.from({ length: rooms }, (_, r) => runRoom(r)))).flat();
clearInterval(sample);
const pct = (list, p) => {
  const s = [...list].sort((a, b) => a - b);
  return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]) : null;
};
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify({ metrics, errors, bytes }));
console.log(JSON.stringify({
  rooms, playersPerRoom: players, rounds,
  seconds: Math.round((performance.now() - began) / 1000),
  ms: Object.fromEntries(Object.entries(metrics).map(([k, v]) => [k, { n: v.length, p50: pct(v, 50), p95: pct(v, 95), p99: pct(v, 99) }])),
  streamMB: Math.round(bytes / 1e6),
  serverRssMB: { first: rss[0], peak: peakRss, last: rss.at(-1) },
  errors,
}));
for (const req of streams) req.destroy();
agent.destroy();
process.exit(0);
