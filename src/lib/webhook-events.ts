import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { quizzes, sessions, webhooks } from "@/lib/db/schema";
import { unseal } from "@/lib/secret-box";
import { createSessionWebhookEvent, deliverWebhook, type SessionWebhookEventType } from "@/lib/webhooks";

async function send(sessionId: string, type: SessionWebhookEventType): Promise<void> {
  const rows = await db
    .select({ session: sessions, hook: webhooks })
    .from(sessions)
    .innerJoin(quizzes, eq(quizzes.id, sessions.quizId))
    .innerJoin(webhooks, eq(webhooks.ownerId, quizzes.ownerId))
    .where(eq(sessions.id, sessionId));
  await Promise.all(
    rows.map(async ({ session, hook }) => {
      const secret = unseal(hook.sealedSecret, "webhook");
      if (!secret) return;
      const event = createSessionWebhookEvent(type, { ...session, joinCode: session.code });
      const result = await deliverWebhook({
        url: hook.url,
        secret,
        event,
        allowPrivateNetworks: process.env.ALLOW_PRIVATE_WEBHOOK_URLS === "true",
      });
      await db
        .update(webhooks)
        .set({ lastStatus: result.success ? "delivered" : (result.lastError ?? "failed").slice(0, 200), lastDeliveryAt: new Date() })
        .where(eq(webhooks.id, hook.id));
    }),
  );
}

/** Fire and forget: a slow or broken receiver must never delay the room. */
export function emitSessionWebhook(sessionId: string, type: SessionWebhookEventType): void {
  void send(sessionId, type).catch((error) =>
    console.error("[webhook] emit failed", error instanceof Error ? error.message : error),
  );
}
