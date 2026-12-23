import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";

// Needs a migrated database: DATABASE_URL and AUTH_SECRET. Skipped without one.
describe.skipIf(!process.env.DATABASE_URL)("webhook retry queue", () => {
  it("retries after a failure and never sends one row twice at once", async () => {
    vi.stubEnv("ALLOW_PRIVATE_WEBHOOK_URLS", "true");
    const { db } = await import("@/lib/db");
    const { users, webhooks, webhookDeliveries } = await import("@/lib/db/schema");
    const { seal } = await import("@/lib/secret-box");
    const { deliverDue } = await import("@/lib/webhook-events");

    let status = 500;
    const ids: string[] = [];
    const server = createServer((req, res) => {
      ids.push(String(req.headers["x-quizza-delivery-id"]));
      res.writeHead(status).end();
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const [user] = await db.insert(users).values({ email: `hook-${Date.now()}@example.org`, name: "Hook" }).returning();
    const [hook] = await db
      .insert(webhooks)
      .values({ ownerId: user.id, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, sealedSecret: seal("s", "webhook") })
      .returning();
    const [row] = await db
      .insert(webhookDeliveries)
      .values({ webhookId: hook.id, event: { id: "evt-1", event: "session.ended", timestamp: 0, apiVersion: "v1", data: {} }, nextAttemptAt: new Date(0) })
      .returning();
    const read = () => db.select().from(webhookDeliveries).where(eq(webhookDeliveries.id, row.id));

    await Promise.all([deliverDue(), deliverDue()]);
    expect(ids).toEqual(["evt-1"]);
    const [waiting] = await read();
    expect(waiting.attempts).toBe(1);
    expect(waiting.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());

    status = 204;
    await db.update(webhookDeliveries).set({ nextAttemptAt: new Date(0) }).where(eq(webhookDeliveries.id, row.id));
    await deliverDue();
    expect(ids).toEqual(["evt-1", "evt-1"]);
    expect(await read()).toHaveLength(0);

    await db.delete(users).where(eq(users.id, user.id));
    server.close();
  });
});
