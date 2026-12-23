// Creates a throwaway live lobby directly in the database for smoke and load tests.
import { spawnSync } from "node:child_process";
import { randomBytes, randomInt } from "node:crypto";
import postgres from "postgres";

export async function seedRoom({ databaseUrl = process.env.DATABASE_URL, rounds = 2, seconds = 10 } = {}) {
  const sql = postgres(databaseUrl, { max: 1 });
  try {
    const [quiz] = await sql`insert into quizzes (title) values ('Smoke room') returning id`;
    for (let i = 0; i < rounds; i++) {
      const [q] = await sql`
        insert into questions (quiz_id, type, position, prompt, time_limit_sec, points)
        values (${quiz.id}, 'multiple_choice', ${i}, ${`Question ${i + 1}`}, ${seconds}, 100) returning id`;
      for (const [position, label] of ["A", "B", "C", "D"].entries())
        await sql`insert into options (question_id, position, label, is_correct)
          values (${q.id}, ${position}, ${label}, ${position === 0})`;
    }
    const code = String(randomInt(100000, 999999));
    const hostToken = randomBytes(24).toString("base64url");
    const [session] = await sql`
      insert into sessions (quiz_id, code, mode, status, host_token)
      values (${quiz.id}, ${code}, 'live', 'lobby', ${hostToken}) returning id`;
    return { code, hostToken, sessionId: session.id, quizId: quiz.id };
  } finally {
    await sql.end();
  }
}

/** A migrated database of our own next to DATABASE_URL, so a smoke test changes no existing one. */
export async function scratchDatabase(base = process.env.DATABASE_URL) {
  const name = `quizza_smoke_${process.pid}_${Date.now()}`;
  const url = new URL(base);
  url.pathname = `/${name}`;
  const admin = postgres(base, { max: 1, onnotice() {} });
  await admin.unsafe(`create database ${name}`);
  const drop = async () => {
    await admin.unsafe(`drop database if exists ${name} with (force)`);
    await admin.end();
  };
  const run = spawnSync(process.execPath, ["src/lib/db/migrate.ts"], {
    env: { ...process.env, DATABASE_URL: url.href }, encoding: "utf8", timeout: 60_000,
  });
  if (run.status !== 0) {
    await drop();
    throw new Error(`migration failed: ${run.stderr}`);
  }
  return { url: url.href, drop };
}
