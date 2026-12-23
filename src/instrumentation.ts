/** Each server process looks for webhook retries, and round deadlines when Postgres schedules them. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.DATABASE_URL) return;
  const { deliverDue } = await import("@/lib/webhook-events");
  setInterval(() => void deliverDue().catch((error) => console.error("[webhook] sweep failed", error)), 15_000).unref();

  if (process.env.REVEAL_SCHEDULER !== "postgres") return;
  const { revealDue } = await import("@/lib/realtime/reveal-worker");
  let running = false;
  setInterval(() => {
    if (running) return;
    running = true;
    void revealDue()
      .catch((error) => console.error("[realtime] reveal sweep failed", error))
      .finally(() => { running = false; });
  }, 500).unref();
}
