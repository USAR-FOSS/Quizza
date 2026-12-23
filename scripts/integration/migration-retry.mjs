// A migration that fails half way must leave nothing behind, and a retry must succeed.
// Creates and drops its own database next to DATABASE_URL.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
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
  const retry = migrate();
  assert.equal(retry.status, 0, retry.stderr);
  console.log("PASS: failed migration rolled back, retry applied all migrations");
} finally {
  await admin.unsafe(`drop database if exists ${name} with (force)`);
  await admin.end();
  rmSync(work, { recursive: true, force: true });
}
