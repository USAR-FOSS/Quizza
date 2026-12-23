/** Each server process looks for webhook retries that have come due. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.DATABASE_URL) return;
  const { deliverDue } = await import("@/lib/webhook-events");
  setInterval(() => void deliverDue().catch((error) => console.error("[webhook] sweep failed", error)), 15_000).unref();
}
