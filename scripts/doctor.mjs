// Checks local configuration. Prints variable names and what to do, never values.
//   node scripts/doctor.mjs [--connect]     --connect also opens a TCP connection to Postgres and Redis
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { connect } from "node:net";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ path: ".env", quiet: true });
const env = process.env;
const set = (name) => Boolean(env[name]?.trim());
let failed = false;
const check = (ok, label, fatal = true) => {
  console.log(`${ok ? "ok  " : fatal ? "FAIL" : "warn"}  ${label}`);
  if (!ok && fatal) failed = true;
};
/** The parsed URL when it uses one of the schemes, otherwise null. */
function url(name, schemes) {
  if (!set(name)) return null;
  let parsed = null;
  try {
    const u = new URL(env[name]);
    if (schemes.includes(u.protocol) && u.hostname) parsed = u;
  } catch {}
  check(Boolean(parsed), `${name} is a ${schemes.join(" or ")}// URL`);
  return parsed;
}

check(Number(process.versions.node.split(".")[0]) === 24, "Node 24");
let pinned = "";
try {
  pinned = JSON.parse(readFileSync(new URL("../package.json", import.meta.url))).packageManager.split("@")[1];
} catch {}
let pnpm = env.npm_config_user_agent?.match(/pnpm\/([\d.]+)/)?.[1];
try {
  pnpm ??= execFileSync("pnpm", ["--version"], { encoding: "utf8", timeout: 5000, stdio: ["ignore", "pipe", "ignore"] }).trim();
} catch {}
check(pnpm?.split(".")[0] === pinned.split(".")[0], `pnpm ${pinned.split(".")[0]} (corepack enable)`, false);

check(set("DATABASE_URL"), "DATABASE_URL set");
const database = url("DATABASE_URL", ["postgres:", "postgresql:"]);
check((env.AUTH_SECRET?.length ?? 0) >= 32, "AUTH_SECRET at least 32 characters");
const app = url("APP_URL", ["http:", "https:"]);
const production = env.NODE_ENV === "production" || Boolean(env.VERCEL);
const local = !app || ["localhost", "127.0.0.1", "[::1]"].includes(app.hostname);
const publicSite = production && !local;
if (production) check(Boolean(app), "APP_URL set: links in mail and reveal callbacks need it");
if (publicSite) check(app?.protocol === "https:", "APP_URL uses https on a public site");

const driver = env.REALTIME_DRIVER || (production ? "redis" : "memory");
if (production) check(driver === "redis", "REALTIME_DRIVER=redis: production rejects the memory driver");
let redis = null;
if (driver === "redis") {
  check(set("REDIS_URL"), "REDIS_URL set for the redis driver");
  redis = url("REDIS_URL", ["redis:", "rediss:"]);
} else check(false, "REALTIME_DRIVER is memory: one process only", false);

check(set("QSTASH_TOKEN") || ["local", "postgres"].includes(env.REVEAL_SCHEDULER),
  "live reveals: QSTASH_TOKEN, REVEAL_SCHEDULER=postgres, or REVEAL_SCHEDULER=local with exactly one process", publicSite);
if (set("QSTASH_TOKEN"))
  check(set("QSTASH_CURRENT_SIGNING_KEY") && set("QSTASH_NEXT_SIGNING_KEY"), "QStash signing keys set");
check(set("OIDC_CLIENT_ID") === set("OIDC_CLIENT_SECRET"), "OIDC client id and secret set together");

if (process.argv.includes("--connect")) {
  for (const [label, target, port] of [["Postgres", database, 5432], ["Redis", redis, 6379]]) {
    if (!target) continue;
    const reached = await new Promise((done) => {
      const socket = connect({ host: target.hostname.replace(/^\[|\]$/g, ""), port: Number(target.port) || port, timeout: 3000 });
      socket.once("connect", () => done(true)).once("error", () => done(false)).once("timeout", () => done(false));
      socket.once("close", () => done(false));
      socket.once("connect", () => socket.end());
    });
    check(reached, `${label} accepts a connection`);
  }
}
process.exit(failed ? 1 : 0);
