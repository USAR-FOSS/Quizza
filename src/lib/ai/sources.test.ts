import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { htmlToText, readLink, readReferences } from "@/lib/ai/sources";

const LONG = "Water boils at 100 degrees Celsius at sea level, and lower on a mountain where the air is thin.";
let server: Server;
let base = "";

beforeAll(async () => {
  server = createServer((req, res) => {
    const send = (type: string, body: string | Buffer) => void res.writeHead(200, { "content-type": type }).end(body);
    if (req.url === "/page") return send("text/html; charset=utf-8", `<title>t</title><nav>Menu</nav><main><p>${LONG}</p></main>`);
    if (req.url === "/pdf") return send("application/pdf", readFileSync("e2e/fixtures/notes.pdf"));
    if (req.url === "/zip") return send("application/zip", "PK");
    if (req.url === "/empty") return send("text/html", "<div id=root></div><script>draw()</script>");
    if (req.url === "/moved") return void res.writeHead(302, { location: "/page" }).end();
    if (req.url === "/loop") return void res.writeHead(302, { location: "/loop" }).end();
    res.writeHead(404).end();
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => void server.close());

describe("source links", () => {
  it("keeps the article and drops the rest of the page", () => {
    const text = htmlToText(
      `<head><title>x</title></head><body>Skip to content<!-- <main> no --><main><h1>Water</h1><p>It <b>boils</b> at 100&nbsp;&deg;C.<sup>[4]</sup> A &lt; B &#8212; ok</p><script>if (a<b) x("</p>")</script><aside>Ad</aside><p>End</p></main><p>Related</p></body>`,
    );
    expect(text).toBe("Water\nIt boils at 100 \u00b0C. A < B \u2014 ok\nEnd");
  });

  it("stays fast on a hostile page", () => {
    const start = performance.now();
    for (const piece of ["<script ", "<", "<a", "<!--", "&#", "\n ", "<p "]) htmlToText(piece.repeat(400_000));
    htmlToText("<" + "a".repeat(2_000_000));
    expect(performance.now() - start).toBeLessThan(5_000);
  });

  it("reads pages, text PDFs and redirects, and explains what it cannot read", async () => {
    expect((await readLink(`${base}/page`, true)).text).toBe(LONG);
    expect((await readLink(`${base}/moved`, true)).name).toContain("/page");
    expect((await readLink(`${base}/pdf`, true)).text).toContain("mitochondria");
    await expect(readLink(`${base}/zip`, true)).rejects.toThrow("only web pages");
    await expect(readLink(`${base}/empty`, true)).rejects.toThrow("no readable text");
    await expect(readLink(`${base}/none`, true)).rejects.toThrow("answered 404");
    await expect(readLink(`${base}/loop`, true)).rejects.toThrow("too many redirects");
  });

  it("never opens the server's own network", async () => {
    await expect(readLink(`${base}/page`)).rejects.toThrow("not allowed");
    await expect(readLink("http://169.254.169.254/latest/meta-data")).rejects.toThrow("not allowed");
  });

  it("tells links from named references", () => {
    expect(readReferences("https://a.org/x\n\n www.b.org \nBiology, chapter 3\nhttps://a.org/x")).toEqual({
      links: ["https://a.org/x", "https://www.b.org"],
      named: ["Biology, chapter 3"],
    });
  });
});
