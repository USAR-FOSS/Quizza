import { and, eq, inArray, lte, sql } from "drizzle-orm";
import { errorText } from "@/lib/api/http";
import { db } from "@/lib/db";
import { quizzes, sessions, webhookDeliveries, webhooks } from "@/lib/db/schema";
import { unseal } from "@/lib/secret-box";
import { createSessionWebhookEvent, deliverWebhook, type SessionWebhookEventType, type WebhookEvent } from "@/lib/webhooks";

/** Wait before each retry: ten seconds up to a day. After the last one the event is dropped. */
export const RETRY_AFTER_SEC = [10, 60, 300, 1800, 7200, 21600, 86400];
// Longer than one request can take, so two instances never send the same row at once.
const LEASE_SEC = 60;
const later = (seconds: number) => new Date(Date.now() + seconds * 1000);

/** Sends whatever is due. Safe to run on every instance: claiming a row moves it out of reach. */
export async function deliverDue(limit = 20): Promise<void> {
  const due = db
    .select({ id: webhookDeliveries.id })
    .from(webhookDeliveries)
    .where(lte(webhookDeliveries.nextAttemptAt, new Date()))
    .orderBy(webhookDeliveries.nextAttemptAt)
    .limit(limit)
    .for("update", { skipLocked: true });
  const claimed = await db
    .update(webhookDeliveries)
    .set({ nextAttemptAt: later(LEASE_SEC), attempts: sql`${webhookDeliveries.attempts} + 1` })
    .where(and(inArray(webhookDeliveries.id, due), lte(webhookDeliveries.nextAttemptAt, new Date())))
    .returning();

  await Promise.all(
    claimed.map(async (row) => {
      const [hook] = await db.select().from(webhooks).where(eq(webhooks.id, row.webhookId));
      const secret = hook && unseal(hook.sealedSecret, "webhook");
      const result = secret
        ? await deliverWebhook({
            url: hook.url,
            secret,
            event: row.event as WebhookEvent,
            maxRetries: 0, // the table is the retry queue
            allowPrivateNetworks: process.env.ALLOW_PRIVATE_WEBHOOK_URLS === "true",
          })
        : null;
      const wait = RETRY_AFTER_SEC[row.attempts - 1];
      if (!result || result.success || wait === undefined)
        await db.delete(webhookDeliveries).where(eq(webhookDeliveries.id, row.id));
      else await db.update(webhookDeliveries).set({ nextAttemptAt: later(wait) }).where(eq(webhookDeliveries.id, row.id));
      if (result)
        await db
          .update(webhooks)
          .set({
            lastStatus: result.success ? "delivered" : `${result.lastError ?? "failed"}${wait ? ", will retry" : ", gave up"}`.slice(0, 200),
            lastDeliveryAt: new Date(),
          })
          .where(eq(webhooks.id, row.webhookId));
    }),
  );
}

async function enqueue(sessionId: string, type: SessionWebhookEventType): Promise<void> {
  const rows = await db
    .select({ session: sessions, hook: webhooks })
    .from(sessions)
    .innerJoin(quizzes, eq(quizzes.id, sessions.quizId))
    .innerJoin(webhooks, eq(webhooks.ownerId, quizzes.ownerId))
    .where(eq(sessions.id, sessionId));
  if (!rows.length) return;
  await db.insert(webhookDeliveries).values(
    rows.map(({ session, hook }) => ({
      webhookId: hook.id,
      event: createSessionWebhookEvent(type, { ...session, joinCode: session.code }),
      nextAttemptAt: new Date(),
    })),
  );
  await deliverDue();
}

/** Fire and forget: a slow or broken receiver must never delay the room. */
export function emitSessionWebhook(sessionId: string, type: SessionWebhookEventType): void {
  void enqueue(sessionId, type).catch((error) =>
    console.error("[webhook] emit failed", errorText(error)),
  );
}
