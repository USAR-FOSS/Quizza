import { eq, sql } from "drizzle-orm";
import { errorText } from "@/lib/api/http";
import { db } from "@/lib/db";
import { revealJobs } from "@/lib/db/schema";
import { revealDueQuestion } from "@/lib/realtime/reveal";

/** Reveals every round whose time is up. Safe on every instance: claiming a job hides it for 30 seconds. */
export async function revealDue(limit = 20): Promise<void> {
  const claimed = await db
    .update(revealJobs)
    .set({ dueAt: sql`now() + interval '30 seconds'` })
    // The database clock decides, so instances with different clocks agree.
    .where(sql`${revealJobs.id} in (
      select id from reveal_jobs where due_at <= now() order by due_at limit ${limit} for update skip locked
    ) and ${revealJobs.dueAt} <= now()`)
    .returning();
  await Promise.all(
    claimed.map(async (job) => {
      try {
        const result = await revealDueQuestion({
          sessionId: job.sessionId,
          questionId: job.questionId,
          questionStartedAt: job.questionStartedAt.toISOString(),
        });
        if (result.status === "early")
          await db.update(revealJobs)
            .set({ dueAt: sql`now() + make_interval(secs => ${result.retryAfter})` })
            .where(eq(revealJobs.id, job.id));
        else await db.delete(revealJobs).where(eq(revealJobs.id, job.id));
      } catch (error) {
        // The lease runs out and any instance tries again.
        console.error("[realtime] reveal job failed", { sessionId: job.sessionId, error: errorText(error) });
      }
    }),
  );
}
