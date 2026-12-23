/**
 * Client IP for rate limiting. Callers can put anything in X-Forwarded-For, so only the
 * entries appended by our own proxies are trusted: count from the right.
 * TRUSTED_PROXY_HOPS=1 (default) fits one reverse proxy or Vercel; 0 ignores the header.
 */
export function ipFromHeaders(headers: { get(name: string): string | null }): string {
  const raw = process.env.TRUSTED_PROXY_HOPS;
  const hops = raw === undefined || raw === "" ? 1 : Math.max(0, Math.trunc(Number(raw)) || 0);
  if (hops === 0) return "local";
  const chain = (headers.get("x-forwarded-for") ?? "").split(",").map((v) => v.trim()).filter(Boolean);
  return chain[chain.length - hops] ?? headers.get("x-real-ip") ?? "local";
}
