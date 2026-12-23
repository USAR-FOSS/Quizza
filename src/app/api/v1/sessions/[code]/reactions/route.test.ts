import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";

vi.mock("@/lib/sessions", () => ({ resolveSession: vi.fn(), getParticipantByToken: vi.fn() }));
vi.mock("@/lib/realtime/bus", () => ({ publish: vi.fn() }));

it("stops reading a reaction body far larger than any reaction", async () => {
  const { POST } = await import("./route");
  let pulled = 0;
  const body = new ReadableStream({
    pull(c) {
      if (++pulled > 100) return c.close();
      c.enqueue(new Uint8Array(1024));
    },
  });
  const req = new NextRequest("http://q.test/r", { method: "POST", body, duplex: "half" } as ConstructorParameters<typeof NextRequest>[1]);
  const res = await POST(req, { params: Promise.resolve({ code: "1" }) });
  expect(res.status).toBe(422);
  expect(pulled).toBeLessThan(10);
});
