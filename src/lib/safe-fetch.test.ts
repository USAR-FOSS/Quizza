import { createServer } from "node:http";
import { describe, expect, it } from "vitest";
import { isPrivateAddress, safeFetch } from "./safe-fetch";

describe("safeFetch", () => {
  it.each(["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.1.1", "::1", "::ffff:127.0.0.1", "fd00::1", "0.0.0.0"])(
    "treats %s as private",
    (ip) => expect(isPrivateAddress(ip)).toBe(true),
  );
  it("allows public addresses", () => {
    expect(isPrivateAddress("93.184.216.34")).toBe(false);
    expect(isPrivateAddress("2606:4700::1111")).toBe(false);
  });
  it("refuses literal, resolved and non-http destinations", async () => {
    for (const url of ["http://127.0.0.1:1/", "http://localhost:1/", "http://[::1]:1/", "http://2130706433/", "file:///etc/passwd"])
      await expect(safeFetch(url)).rejects.toThrow(/not allowed|Only plain/);
  });
  it("reaches a local server only with the operator opt-in, without following redirects", async () => {
    const server = createServer((_, res) => res.writeHead(302, { location: "http://169.254.169.254/" }).end());
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const { port } = server.address() as { port: number };
    await expect(safeFetch(`http://localhost:${port}/`, { allowPrivate: true })).resolves.toMatchObject({ status: 302 });
    server.close();
  });
});
