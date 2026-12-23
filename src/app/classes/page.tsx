import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { ClassForm, LeaveClass } from "@/components/classes/classroom";
import { Sheet } from "@/components/site/page";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { classes, enrollments, quizzes, sessions } from "@/lib/db/schema";

export const metadata = { title: "Classes - quizza" };

async function Inner() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/classes");
  const [teaching, joined] = await Promise.all([
    db.select().from(classes).where(eq(classes.ownerId, user.id)).orderBy(desc(classes.createdAt)),
    db.select({ id: classes.id, name: classes.name }).from(enrollments).innerJoin(classes, eq(classes.id, enrollments.classId)).where(eq(enrollments.userId, user.id)),
  ]);
  const work = joined.length
    ? await db
        .select({ id: sessions.id, code: sessions.code, status: sessions.status, classId: sessions.classId, dueAt: sessions.dueAt, title: quizzes.title })
        .from(sessions)
        .innerJoin(quizzes, eq(quizzes.id, sessions.quizId))
        .where(and(inArray(sessions.classId, joined.map((c) => c.id)), ne(sessions.status, "lobby")))
        .orderBy(desc(sessions.dueAt))
    : [];
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <section aria-labelledby="learning" className="panel space-y-5">
        <h2 id="learning" className="font-display text-2xl font-extrabold">Learning</h2>
        <ClassForm kind="join" />
        {joined.map((c) => (
          <div key={c.id} className="rounded-2xl bg-paper p-4">
            <div className="flex items-baseline justify-between"><h3 className="font-display text-lg font-bold">{c.name}</h3><LeaveClass classId={c.id} /></div>
            <ul className="divide-y-2 divide-ink/10">
              {work.filter((w) => w.classId === c.id).map((w) => (
                <li key={w.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>{w.title} <span className="text-sm text-ink-soft">due {w.dueAt?.toISOString().slice(0, 16).replace("T", " ")} UTC</span></span>
                  <Link className="font-semibold underline" href={w.status === "ended" ? `/results/${w.id}` : `/play/${w.code}`}>{w.status === "ended" ? "Results" : "Open"}</Link>
                </li>
              ))}
            </ul>
            {!work.some((w) => w.classId === c.id) && <p className="text-sm text-ink-soft">Nothing assigned yet.</p>}
          </div>
        ))}
      </section>
      <section aria-labelledby="teaching" className="panel space-y-5">
        <h2 id="teaching" className="font-display text-2xl font-extrabold">Teaching</h2>
        <ClassForm kind="create" />
        <ul className="space-y-2">
          {teaching.map((c) => (
            <li key={c.id}><Link className="group flex items-center justify-between gap-3 rounded-2xl bg-paper px-4 py-3 transition-transform hover:-translate-y-0.5" href={`/classes/${c.id}`}><b className="group-hover:underline">{c.name}</b><code className="font-mono text-sm text-ink-soft">{c.joinCode}</code></Link></li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function Page() {
  return (
    <Sheet>
        <h1 className="headline mb-10 text-6xl sm:text-7xl">Classes</h1>
        <Suspense fallback={<div role="status" aria-label="Loading" className="skeleton h-64 rounded-3xl" />}><Inner /></Suspense>
    </Sheet>
  );
}
