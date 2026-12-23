// Reports which settings are present. Values are never printed.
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

check(Number(process.versions.node.split(".")[0]) === 24, "Node 24");
check(set("DATABASE_URL"), "DATABASE_URL set");
check((env.AUTH_SECRET?.length ?? 0) >= 32, "AUTH_SECRET at least 32 characters");
if (env.REALTIME_DRIVER === "redis") check(set("REDIS_URL"), "REDIS_URL set for the redis driver");
else check(false, "REALTIME_DRIVER is not redis: one process only", false);
check(set("QSTASH_TOKEN") || env.REVEAL_SCHEDULER === "local", "live reveals: QSTASH_TOKEN or REVEAL_SCHEDULER=local", false);
if (set("QSTASH_TOKEN"))
  check(set("QSTASH_CURRENT_SIGNING_KEY") && set("QSTASH_NEXT_SIGNING_KEY"), "QStash signing keys set");
check(set("OIDC_CLIENT_ID") === set("OIDC_CLIENT_SECRET"), "OIDC client id and secret set together");
process.exit(failed ? 1 : 0);
