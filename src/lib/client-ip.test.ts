import { afterEach, describe, expect, it } from "vitest";
import { ipFromHeaders } from "./client-ip";

const h = (xff: string) => new Headers({ "x-forwarded-for": xff });
afterEach(() => delete process.env.TRUSTED_PROXY_HOPS);

describe("ipFromHeaders", () => {
  it("ignores entries a caller prepended", () => {
    expect(ipFromHeaders(h("1.1.1.1, 9.9.9.9"))).toBe("9.9.9.9");
  });
  it("supports two proxies and no proxy", () => {
    process.env.TRUSTED_PROXY_HOPS = "2";
    expect(ipFromHeaders(h("6.6.6.6, 9.9.9.9, 10.0.0.1"))).toBe("9.9.9.9");
    process.env.TRUSTED_PROXY_HOPS = "0";
    expect(ipFromHeaders(h("9.9.9.9"))).toBe("local");
  });
});
