// A migration that fails half way must leave nothing behind, and a retry must succeed.
// Creates and drops its own database next to DATABASE_URL.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import postgres from "postgres";

const base = new URL(process.env.DATABASE_URL ?? "");
const name = `quizza_retry_${process.pid}`;
const target = new URL(base);
target.pathname = `/${name}`;
const work = mkdtempSync(join(tmpdir(), "quizza-migrate-"));
const admin = postgres(base.href, { max: 1 });

const migrate = () =>
  spawnSync(process.execPath, [resolve("src/lib/db/migrate.ts")], {
    cwd: work,
    env: { ...process.env, DATABASE_URL: target.href },
    encoding: "utf8",
    timeout: 60_000,
  });
const migrateAsync = () =>
  new Promise((done) => {
    const child = spawn(process.execPath, [resolve("src/lib/db/migrate.ts")], {
      cwd: work, env: { ...process.env, DATABASE_URL: target.href }, stdio: "ignore", timeout: 60_000,
    });
    child.on("exit", done);
  });

try {
  await admin.unsafe(`create database ${name}`);
  cpSync("drizzle", join(work, "drizzle"), { recursive: true });
  symlinkSync(resolve("node_modules"), join(work, "node_modules"));
  const files = readdirSync("drizzle").filter((f) => f.endsWith(".sql")).sort();
  const last = join(work, "drizzle", files.at(-1));
  const good = readFileSync(last, "utf8");
  writeFileSync(last, `${good}\n--> statement-breakpoint\nselect * from table_that_does_not_exist;`);
  assert.notEqual(migrate().status, 0, "the broken migration should fail");

  const db = postgres(target.href, { max: 1 });
  const [{ tables }] = await db`select count(*)::int as tables from information_schema.tables where table_schema = 'public'`;
  await db.end();
  assert.equal(tables, 0, "a failed run must roll back completely");

  writeFileSync(last, good);
  // Two deploys at once: the advisory lock makes one wait, and the second finds nothing to do.
  assert.deepEqual(await Promise.all([migrateAsync(), migrateAsync()]), [0, 0], "concurrent retries should both succeed");
  const again = migrate();
  assert.equal(again.status, 0, again.stderr);
  const check = postgres(target.href, { max: 1 });
  const [{ journal }] = await check`select count(*)::int as journal from drizzle.__drizzle_migrations`;
  await check.end();
  assert.equal(journal, files.length, "every migration is journalled exactly once");
  console.log(`PASS: failed migration rolled back; concurrent and repeated retries applied ${files.length} migrations once`);
} finally {
  await admin.unsafe(`drop database if exists ${name} with (force)`);
  await admin.end();
  rmSync(work, { recursive: true, force: true });
}
