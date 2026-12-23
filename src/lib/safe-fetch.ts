/**
 * Outbound requests to URLs that users choose (webhooks, custom AI endpoints).
 * Private, loopback, link-local and reserved addresses are refused at connect time, so a
 * DNS answer cannot change between the check and the connection. Redirects are not followed.
 */
import { lookup } from "node:dns";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";

const blocked = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3],
] as const) blocked.addSubnet(net, bits, "ipv4");
// ::/96 and the NAT64/6to4 prefixes can smuggle an IPv4 destination; IPv4-mapped is checked as IPv4 by BlockList.
for (const [net, bits] of [["::", 96], ["64:ff9b::", 96], ["2002::", 16], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]] as const)
  blocked.addSubnet(net, bits, "ipv6");

export function isPrivateAddress(address: string): boolean {
  const family = isIP(address);
  return family === 0 || blocked.check(address, family === 4 ? "ipv4" : "ipv6");
}

export class UnsafeUrlError extends Error {}

export type SafeRequest = {
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  maxBytes?: number;
  /** Operator opt-in only, never from request input. */
  allowPrivate?: boolean;
};

const guardedLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "", 4);
    if (addresses.some((a) => isPrivateAddress(a.address)))
      return callback(new UnsafeUrlError("That address is not allowed"), "", 4);
    if (options.all) return (callback as unknown as (e: null, a: typeof addresses) => void)(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

export type SafeResponse = { status: number; text: string; bytes: Buffer; contentType: string; location: string };

export function safeFetch(rawUrl: string, init: SafeRequest = {}): Promise<SafeResponse> {
  const { method = "GET", headers = {}, body, timeoutMs = 10_000, maxBytes = 1_000_000, allowPrivate = false } = init;
  return new Promise((resolve, reject) => {
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      return reject(new UnsafeUrlError("Enter a full http or https URL"));
    }
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password)
      return reject(new UnsafeUrlError("Only plain http and https URLs are allowed"));
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (!allowPrivate && isIP(host) && isPrivateAddress(host))
      return reject(new UnsafeUrlError("That address is not allowed"));

    const send = url.protocol === "https:" ? httpsRequest : httpRequest;
    const req = send(
      url,
      { method, headers, lookup: allowPrivate ? undefined : guardedLookup, signal: AbortSignal.timeout(timeoutMs) },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) req.destroy(new Error("Response too large"));
          else chunks.push(chunk);
        });
        res.on("end", () => {
          const bytes = Buffer.concat(chunks);
          resolve({
            status: res.statusCode ?? 0,
            text: bytes.toString("utf8"),
            bytes,
            contentType: res.headers["content-type"] ?? "",
            location: res.headers.location ?? "",
          });
        });
        res.on("error", reject);
      },
    );
    req.on("error", reject);
    req.end(body);
  });
}
