import { createHash, createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, type APIRequestContext } from "@playwright/test";
import postgres from "postgres";

// Runs what docs/api-cookbook.md prints against the running server.
const doc = readFileSync("docs/api-cookbook.md", "utf8");
const blocks = (lang: string, from = doc) => [...from.matchAll(new RegExp("^ *```" + lang + "\\n([\\s\\S]*?)\\n *```", "gm"))].map((m) => m[1]);
const section = (from: string, to: string) => doc.slice(doc.indexOf(from), doc.indexOf(to));
const Q = "22222222-2222-4222-8222-222222222222";
const RIGHT = "33333333-3333-4333-8333-333333333331";

/** The curl lines of one block: method, path, headers and body. */
function parse(curl: string) {
  const text = curl.replace(/\\\n/g, " ");
  const url = text.match(/"http:\/\/localhost:3000([^"]+)"/)![1];
  return {
    method: text.match(/-X (\w+)/)?.[1] ?? "GET",
    url,
    headers: Object.fromEntries([...text.matchAll(/-H "([^:"]+): ([^"]+)"/g)].map((m) => [m[1], m[2]])),
    data: text.match(/-d '([\s\S]*?)'/)?.[1],
  };
}

/** The same fields, all the way down. Values such as times and ids may differ. */
function shape(value: unknown): unknown {
  if (Array.isArray(value)) return value.length ? [shape(value[0])] : [];
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, shape(v)]));
  return null;
}

test("every cookbook request answers as written", async ({ request, browserName }) => {
  test.skip(browserName !== "chromium", "no browser is involved");
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice() {} });
  const [seed, cleanup] = blocks("sql");
  await sql.unsafe(cleanup);
  await sql.unsafe(seed);
  const call = async (spec: ReturnType<typeof parse>, context: APIRequestContext = request) =>
    context.fetch(spec.url, { method: spec.method, headers: { "x-forwarded-for": "10.77.0.1", ...spec.headers }, data: spec.data });
  const success = (from: string, to: string) => {
    const part = section(from, to);
    return JSON.parse(blocks("json", part.slice(part.search(/Success response \(`20[01]/)))[0]);
  };
  const curls = blocks("bash").filter((b) => b.includes("localhost:3000")).map(parse);
  const [lookup, joinRoom, list, view, submit, results, exportCsv] = curls;
  expect(curls).toHaveLength(7);
  const fails = async (spec: ReturnType<typeof parse>, status: number, code: string) => {
    const res = await call(spec);
    expect([res.status(), (await res.json()).error.code], `${spec.method} ${spec.url}`).toEqual([status, code]);
  };
  const body = (spec: ReturnType<typeof parse>, patch: object) => ({ ...spec, data: JSON.stringify({ ...JSON.parse(spec.data!), ...patch }) });

  let res = await call(lookup);
  expect(res.status()).toBe(200);
  expect(shape(await res.json())).toEqual(shape(success("### 1. Room lookup", "### 2.")));
  res = await call(joinRoom);
  expect(res.status()).toBe(201);
  expect(shape(await res.json())).toEqual(shape(success("### 2. Participant join", "### 3.")));
  res = await call(list);
  expect(res.status()).toBe(200);
  expect(shape(await res.json())).toEqual(shape(success("#### Step 3A", "#### Step 3B")));
  res = await call(view);
  expect(res.status()).toBe(200);
  const viewed = await res.json();
  expect(shape(viewed)).toEqual(shape(success("#### Step 3B", "### 4.")));
  const answer = body(submit, { viewToken: viewed.viewToken });

  await fails({ ...list, headers: {} }, 401, "missing_token");
  await fails({ ...view, url: view.url.replace(Q, RIGHT) }, 404, "question_not_found");
  await fails({ ...view, headers: { "x-client-token": "nobody" } }, 401, "invalid_token");
  await fails(body(submit, { viewToken: "forged" }), 422, "invalid_view_token");
  await fails(body(answer, { optionId: Q }), 422, "invalid_option");

  res = await call(answer);
  expect(res.status()).toBe(200);
  expect(shape(await res.json())).toEqual(shape(success("### 4. Submitting", "### 5.")));
  await fails(answer, 409, "already_answered");

  res = await call(results);
  expect(res.status()).toBe(200);
  const actual = await res.json();
  const written = success("### 5. Authorized results", "### 6.");
  expect(Object.keys(actual).sort()).toEqual(Object.keys(written).sort());
  expect(Object.keys(actual.questionStats[0]).sort()).toEqual(Object.keys(written.questionStats[0]).sort());
  await fails({ ...results, url: "/api/v1/sessions/000000/results" }, 404, "session_not_found");

  res = await call(exportCsv);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-disposition"]).toBe('attachment; filename="quizza-948201.csv"');
  expect((await res.text()).split("\n")[0]).toBe(blocks("http", section("### 6.", "## Standard"))[0].split("\n\n")[1].split("\n")[0]);
  await fails({ ...exportCsv, headers: {} }, 403, "forbidden");
  await fails({ ...exportCsv, url: "/api/v1/sessions/000000/export" }, 404, "session_not_found");

  await fails({ ...lookup, url: "/api/v1/sessions/000000" }, 404, "session_not_found");
  await fails(body(joinRoom, { nickname: "" }), 422, "validation_error");
  await fails(body(joinRoom, { nickname: "shit" }), 422, "nickname_rejected");
  await sql`update sessions set opens_at = now() + interval '1 hour' where code = '948201'`;
  await fails(joinRoom, 409, "session_not_open");
  await sql`update sessions set opens_at = now() - interval '1 hour', status = 'ended' where code = '948201'`;
  await fails(joinRoom, 409, "session_ended");
  await sql`update sessions set status = 'active' where code = '948201'`;

  // Owner API with a token, as the last recipe shows it.
  const token = `qz_cookbook${Date.now()}`;
  await sql`insert into api_tokens (owner_id, name, scopes, token_hash, expires_at)
    values ('00000000-0000-4000-8000-000000000001', 'cookbook', ${sql.json(["quiz:read", "quiz:write"])}, ${createHash("sha256").update(token).digest("hex")}, now() + interval '1 hour')`;
  const auth = { authorization: `Bearer ${token}` };
  res = await request.get("/api/v1/quizzes/11111111-1111-4111-8111-111111111111/export", { headers: auth });
  expect(res.status()).toBe(200);
  res = await request.post("/api/v1/quizzes/import?preview=1", { headers: { ...auth, "content-type": "application/json" }, data: await res.text() });
  expect(res.status(), await res.text()).toBe(200);

  // The verification recipe agrees with how deliveries are signed.
  const { signWebhookPayload, verifyWebhookSignature } = await import("../src/lib/webhooks");
  const signed = signWebhookPayload("{}", "secret", 1_000);
  expect(signed.signature).toContain(createHmac("sha256", "secret").update("1000.{}").digest("hex"));
  expect(verifyWebhookSignature({ payload: "{}", signature: signed.signature, timestamp: 1_000, secret: "secret", nowSec: 1_100 })).toEqual({ valid: true });
  await sql.unsafe(cleanup);
  await sql.end();
});
