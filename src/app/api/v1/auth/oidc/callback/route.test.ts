import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  verify: vi.fn(),
  lookup: vi.fn(),
  update: vi.fn(),
  insert: vi.fn(),
  session: vi.fn(),
  current: vi.fn(),
  cookie: vi.fn(),
}));
vi.mock("jose", () => ({ createRemoteJWKSet: vi.fn(), jwtVerify: mocks.verify }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: mocks.cookie, delete: vi.fn() }) }));
vi.mock("@/lib/auth", () => ({ oidcEnabled: () => true, getCurrentUser: mocks.current, createSessionCookie: mocks.session, sanitizeRedirectPath: (next: string | undefined, fallback: string) => next ?? fallback }));
vi.mock("@/lib/db", () => ({
  db: {
    select: () => ({ from: () => ({ where: () => ({ limit: mocks.lookup }) }) }),
    update: () => ({ set: (values: unknown) => ({ where: () => mocks.update(values) }) }),
    insert: () => ({ values: (values: unknown) => ({ returning: () => mocks.insert(values) }) }),
  },
}));
import { GET } from "./route";

const claims = { sub: "provider-user", nonce: "nonce", email: "host@example.org", email_verified: true };
const request = () => new NextRequest("http://localhost:3000/api/v1/auth/oidc/callback?code=code&state=state");

describe("OIDC account identity", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("OIDC_ISSUER", "https://identity.example.org");
    vi.stubEnv("OIDC_CLIENT_ID", "quizza");
    vi.stubEnv("OIDC_CLIENT_SECRET", "test-secret");
    const cookies: Record<string, string> = { oidc_state: "state", oidc_verifier: "verifier", oidc_nonce: "nonce" };
    mocks.cookie.mockImplementation((key: string) => cookies[key] ? { value: cookies[key] } : undefined);
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => Response.json({ id_token: "signed-token" })));
    mocks.verify.mockResolvedValue({ payload: claims });
    mocks.lookup.mockResolvedValue([]);
    mocks.insert.mockResolvedValue([{ id: "new-account" }]);
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it.each([undefined, false, "true"])("rejects an email without boolean verification (%s)", async (verified) => {
    mocks.verify.mockResolvedValue({ payload: { ...claims, email_verified: verified } });
    const response = await GET(request());
    expect(response.headers.get("location")).toContain("oidc_email_unverified");
    expect(mocks.lookup).not.toHaveBeenCalled();
    expect(mocks.session).not.toHaveBeenCalled();
  });

  it.each([null, "other-provider-user"])("never links a matching email account with subject %s", async (subject) => {
    mocks.lookup.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: "victim", subject }]);
    const response = await GET(request());
    expect(response.headers.get("location")).toContain("oidc_account_conflict");
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.session).not.toHaveBeenCalled();
  });

  it("signs in the same subject without overwriting another account", async () => {
    mocks.lookup.mockResolvedValue([{ id: "existing", subject: claims.sub }]);
    const response = await GET(request());
    expect(response.headers.get("location")).toBe("http://localhost:3000/dashboard");
    expect(mocks.session).toHaveBeenCalledWith("existing", 1);
    expect(mocks.verify).toHaveBeenCalledWith("signed-token", undefined, {
      issuer: "https://identity.example.org", audience: "quizza", algorithms: ["RS256"],
    });
  });

  it("rejects an existing subject changing email to another account's address", async () => {
    mocks.lookup.mockResolvedValueOnce([{ id: "existing" }]).mockResolvedValueOnce([{ id: "other" }]);
    expect((await GET(request())).headers.get("location")).toContain("oidc_account_conflict");
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.session).not.toHaveBeenCalled();
  });

  it("creates a new account for a new subject with an unused verified email", async () => {
    expect((await GET(request())).headers.get("location")).toBe("http://localhost:3000/dashboard");
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ subject: claims.sub, email: claims.email }));
    expect(mocks.session).toHaveBeenCalledWith("new-account", 1);
  });

  it("rejects a mismatched nonce before account access", async () => {
    mocks.verify.mockResolvedValue({ payload: { ...claims, nonce: "wrong" } });
    expect((await GET(request())).headers.get("location")).toContain("oidc_nonce");
    expect(mocks.lookup).not.toHaveBeenCalled();
    expect(mocks.session).not.toHaveBeenCalled();
  });

  it("links the provider identity only for the signed-in user who started the flow", async () => {
    mocks.cookie.mockImplementation((key: string) => ({ value: ({ oidc_state: "state", oidc_verifier: "v", oidc_nonce: "nonce", oidc_link: "me" } as Record<string, string>)[key] }));
    mocks.current.mockResolvedValue({ id: "someone-else", subject: null });
    expect((await GET(request())).headers.get("location")).toContain("oidc_link");
    expect(mocks.update).not.toHaveBeenCalled();
    mocks.current.mockResolvedValue({ id: "me", subject: null });
    expect((await GET(request())).headers.get("location")).toContain("linked=1");
    expect(mocks.update).toHaveBeenCalledWith({ subject: claims.sub });
  });

  it("refuses to link on a stale sign-in at the provider", async () => {
    mocks.cookie.mockImplementation((key: string) => ({ value: ({ oidc_state: "state", oidc_verifier: "v", oidc_nonce: "nonce", oidc_link: "me" } as Record<string, string>)[key] }));
    mocks.current.mockResolvedValue({ id: "me", subject: null });
    mocks.lookup.mockResolvedValue([]);
    mocks.verify.mockResolvedValue({ payload: { ...claims, auth_time: Math.floor(Date.now() / 1000) - 3600 } });
    expect((await GET(request())).headers.get("location")).toContain("oidc_link");
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
