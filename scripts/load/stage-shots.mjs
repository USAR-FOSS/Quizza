// Seeds rooms of 2, 30 and 1000, screenshots the projector and measures frame rate on the real GPU.
//   (server on :3100) DATABASE_URL=... CHROME_PATH=... node scripts/load/stage-shots.mjs
import { chromium } from "@playwright/test";
import postgres from "postgres";
import { seedRoom } from "../lib/seed-room.mjs";

const base = "http://localhost:3100";
const dir = process.env.SHOTS_DIR ?? "test-results/stage";
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
const inks = ["grape", "coral", "sky", "mint", "sun", "lime"];
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ["--use-angle=gl-egl", "--enable-gpu", "--ignore-gpu-blocklist"],
});
for (const [n, theme] of [[2, "coral"], [30, "sun"], [1000, "study"]]) {
  const room = await seedRoom({ rounds: 2, seconds: 240 });
  await sql`update quizzes set theme = ${theme}, title = ${`Room of ${n}`} where id = ${room.quizId}`;
  const people = Array.from({ length: n }, (_, i) => ({ session_id: room.sessionId, nickname: `${["Asha", "Ravi", "Meena", "Kabir", "Lila", "Noor"][i % 6]} ${i + 1}`, avatar_color: inks[i % 6], client_token: `${room.code}-${i}` }));
  const rows = await sql`insert into participants ${sql(people)} returning id`;
  const control = (action) =>
    fetch(`${base}/api/v1/sessions/${room.code}/control`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${room.hostToken}` }, body: JSON.stringify({ action }) }).then(async (r) => r.ok || console.log(action, r.status, await r.text()));
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on("pageerror", (e) => console.log("pageerror", e.message));
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`quizza:host:${room.code}`, room.hostToken]);
  await control("start");
  await page.goto(`${base}/host/${room.code}`);
  await page.waitForSelector("canvas");
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `${dir}/room-${n}-question.png` });
  const fps = await page.evaluate(
    () =>
      new Promise((done) => {
        let frames = 0;
        const start = performance.now();
        requestAnimationFrame(function tick(now) {
          frames++;
          if (now - start < 5000) requestAnimationFrame(tick);
          else done(Math.round((frames * 1000) / (now - start)));
        });
      }),
  );
  const gpu = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown";
  });
  console.log(JSON.stringify({ n, fps, gpu }));
  const [q] = await sql`select q.id from questions q where q.quiz_id = ${room.quizId} order by position limit 1`;
  const options = await sql`select id from options where question_id = ${q.id} order by position`;
  await sql`insert into answers ${sql(rows.filter((_, i) => i % 11 !== 10).map((r, i) => ({ session_id: room.sessionId, question_id: q.id, participant_id: r.id, option_id: options[n === 2 ? i : [0, 0, 0, 1, 1, 2, 3][i % 7]].id })))}`;
  await control("stop_timer");
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${dir}/room-${n}-drumroll.png` });
  await page.waitForTimeout(3800);
  await page.screenshot({ path: `${dir}/room-${n}-reveal.png` });
  await control("next");
  await control("stop_timer");
  await page.waitForTimeout(1500);
  await control("next");
  await page.waitForTimeout(4500);
  await page.screenshot({ path: `${dir}/room-${n}-podium.png` });
  await page.close();
}
await browser.close();
await sql.end();
