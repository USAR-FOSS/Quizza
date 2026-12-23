import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import nextConfig from "../../next.config";
import { errorText, handle } from "@/lib/api/http";
import { NextRequest } from "next/server";

// An empty working directory, so no .env file of the developer is read.
const empty = mkdtempSync(join(tmpdir(), "quizza-tooling-"));
afterAll(() => rmSync(empty, { recursive: true, force: true }));
const run = (script: string, env: Record<string, string> = {}, args: string[] = []) =>
  spawnSync(process.execPath, [resolve("scripts", script), ...args], {
    cwd: empty, env: { PATH: process.env.PATH, ...env } as unknown as NodeJS.ProcessEnv, encoding: "utf8",
  });
const good = { DATABASE_URL: "postgres://u:pw-hidden@localhost:5432/q", AUTH_SECRET: "s".repeat(32) };

describe("configuration doctor", () => {
  it("passes development and localhost production", () => {
    expect(run("doctor.mjs", good).status).toBe(0);
    expect(run("doctor.mjs", { ...good, NODE_ENV: "production", APP_URL: "http://localhost:3000", REDIS_URL: "redis://localhost:6379" }).status).toBe(0);
  });
  it("blocks a public production site without https or a reveal scheduler", () => {
    const result = run("doctor.mjs", { ...good, NODE_ENV: "production", APP_URL: "http://quiz.example", REDIS_URL: "redis://localhost:6379" });
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("FAIL  APP_URL uses https");
    expect(result.stdout).toContain("FAIL  live reveals");
  });
  it("blocks a missing secret and a malformed URL without printing any value", () => {
    const result = run("doctor.mjs", { DATABASE_URL: "mysql://u:pw-hidden@db/q" });
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("FAIL  AUTH_SECRET");
    expect(result.stdout).toContain("FAIL  DATABASE_URL is a");
    expect(result.stdout + result.stderr).not.toContain("pw-hidden");
  });
});

it("the link check names a broken file and a broken heading", () => {
  writeFileSync(join(empty, "a b.md"), "# Real heading\n");
  writeFileSync(join(empty, "index.md"), "[ok](<a b.md#real-heading>) [route](/docs) [web](https://example.org)\n");
  expect(run("check-doc-links.mjs", {}, [empty]).status).toBe(0);
  writeFileSync(join(empty, "index.md"), "[gone](missing.md) [anchor](a%20b.md#nope)\n");
  const result = run("check-doc-links.mjs", {}, [empty]);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("missing file missing.md");
  expect(result.stderr).toContain("missing heading a%20b.md#nope");
});

it("sends a content security policy that only /docs widens", async () => {
  const rules = await nextConfig.headers!();
  const policy = (source: string) => rules.find((r) => r.source === source)!.headers.find((h) => h.key === "Content-Security-Policy")!.value;
  for (const directive of ["default-src 'self'", "object-src 'none'", "frame-ancestors 'none'", "base-uri 'self'"])
    expect(policy("/:path*")).toContain(directive);
  expect(policy("/:path*")).not.toContain("jsdelivr");
  expect(policy("/docs")).toContain("https://cdn.jsdelivr.net");
});

it("keeps query values out of logs and replaces a bad correlation id", async () => {
  const failed = new Error("Failed query: insert into users\nparams: a@example.org,secret answer");
  expect(errorText(failed)).toContain("params: [redacted]");
  expect(errorText(failed)).not.toMatch(/example\.org|secret answer/);
  const route = handle(async () => new Response("ok"));
  const id = async (given: string) =>
    (await route(new NextRequest("http://q.test", { headers: { "x-request-id": given } }), undefined)).headers.get("x-request-id");
  expect(await id("proxy-id-123")).toBe("proxy-id-123");
  expect(await id("x".repeat(200))).toMatch(/^[0-9a-f-]{36}$/);
});

it("LTI proof of concept: gradebook cells reach a platform's line item", async () => {
  const { toScore, postScore } = await import("../../scripts/poc/lti-score.mjs");
  const got: { url?: string; type?: string; body: unknown }[] = [];
  const platform = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      got.push({ url: req.url, type: req.headers["content-type"], body: JSON.parse(body) });
      res.writeHead(req.headers.authorization === "Bearer t" ? 200 : 401).end();
    });
  });
  await new Promise<void>((done) => platform.listen(0, "127.0.0.1", done));
  const item = `http://127.0.0.1:${(platform.address() as AddressInfo).port}/lineitems/1`;
  try {
    expect(toScore("u", "", 300)).toBeNull();
    await postScore(item, "t", toScore("u", "80 (incomplete, ungraded, late)", 300, "2026-01-01T00:00:00.000Z")!);
    expect(got[0]).toEqual({
      url: "/lineitems/1/scores",
      type: "application/vnd.ims.lis.v1.score+json",
      body: { userId: "u", scoreGiven: 80, scoreMaximum: 300, activityProgress: "InProgress", gradingProgress: "PendingManual", timestamp: "2026-01-01T00:00:00.000Z" },
    });
    await expect(postScore(item, "wrong", toScore("u", "300", 300)!)).rejects.toThrow("401");
  } finally {
    platform.close();
  }
});
