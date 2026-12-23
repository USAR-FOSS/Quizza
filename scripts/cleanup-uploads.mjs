// Removes uploads nothing points at. Dry run by default.
//   node scripts/cleanup-uploads.mjs [--days 7] [--delete]
import postgres from "postgres";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
const args = process.argv.slice(2);
const days = args.includes("--days") ? Number(args[args.indexOf("--days") + 1]) : 7;
if (!Number.isFinite(days) || days < 1) throw new Error("--days must be at least 1");

// Every column that can hold an upload URL. Cast whole JSON documents to text so new keys are covered.
const unreferenced = (sql) => sql`
  created_at < now() - make_interval(days => ${days})
  and not exists (select 1 from questions q where q.media_url like '%' || u.id || '%')
  and not exists (select 1 from quizzes z where z::text like '%' || u.id || '%')
  and not exists (select 1 from participants p where p.avatar_url like '%' || u.id || '%')
  and not exists (select 1 from sessions s where s.quiz_snapshot::text like '%' || u.id || '%')`;

const sql = postgres(process.env.DATABASE_URL, { max: 1 });
const rows = args.includes("--delete")
  ? await sql`delete from uploads u where ${unreferenced(sql)} returning id, length(data) as bytes`
  : await sql`select id, length(data) as bytes from uploads u where ${unreferenced(sql)}`;
const mb = (rows.reduce((n, r) => n + r.bytes, 0) / 1048576).toFixed(2);
console.log(`${args.includes("--delete") ? "deleted" : "would delete"} ${rows.length} upload(s), ${mb} MB`);
await sql.end();
