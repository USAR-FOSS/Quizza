import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";
import { AssignForm, LearnerRow, LeaveClass } from "@/components/classes/classroom";
import { Sheet } from "@/components/site/page";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { enrollments, quizzes, sessions, users } from "@/lib/db/schema";
import { requireClass } from "@/lib/gradebook";

export const metadata = { title: "Class - quizza" };

async function Inner({ params }: { params: Promise<{ classId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/classes");
  const { classId } = await params;
  const room = await requireClass(user.id, classId).catch(() => notFound());
  const [learners, mine, work] = await Promise.all([
    db.select({ id: users.id, name: users.name, extra: enrollments.extraTimePct }).from(enrollments).innerJoin(users, eq(users.id, enrollments.userId)).where(eq(enrollments.classId, classId)).orderBy(asc(users.name)),
    db.select({ id: quizzes.id, title: quizzes.title }).from(quizzes).where(eq(quizzes.ownerId, user.id)).orderBy(desc(quizzes.updatedAt)),
    db.select({ id: sessions.id, dueAt: sessions.dueAt, title: quizzes.title }).from(sessions).innerJoin(quizzes, eq(quizzes.id, sessions.quizId)).where(eq(sessions.classId, classId)).orderBy(desc(sessions.createdAt)),
  ]);
  return (
    <div className="space-y-6">
      <header className="mb-10">
        <Link href="/classes" className="font-semibold text-grape hover:underline">Classes</Link>
        <h1 className="stencil mt-2 text-6xl sm:text-7xl">{room.name}</h1>
        <p className="mt-4 text-lg">Learners join with the code <code className="ml-1 rounded-xl bg-grape px-3 py-1.5 font-mono font-bold text-paper">{room.joinCode}</code></p>
      </header>
      <section className="panel space-y-5">
        <h2 className="font-display text-2xl font-extrabold">Assignments</h2>
        <AssignForm classId={classId} quizzes={mine} />
        <ul className="divide-y-2 divide-ink/10">
          {work.map((w) => (
            <li key={w.id} className="flex flex-wrap justify-between gap-3 py-2">
              <span>{w.title} <span className="text-sm text-ink-soft">due {w.dueAt?.toISOString().slice(0, 16).replace("T", " ")} UTC</span></span>
              <span className="flex gap-4 font-semibold underline"><Link href={`/results/${w.id}`}>Results</Link><Link href={`/results/${w.id}/grade`}>Mark open answers</Link></span>
            </li>
          ))}
        </ul>
        {!work.length && <p className="text-ink-soft">Nothing assigned yet.</p>}
        <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold underline underline-offset-4">
          <a href={`/api/v1/classes/${classId}/gradebook`}>Gradebook CSV</a>
          <a href={`/api/v1/classes/${classId}/gradebook?emails=1`}>With email addresses</a>
        </p>
      </section>
      <section className="panel">
        <h2 className="font-display text-2xl font-extrabold">Learners ({learners.length})</h2>
        {!learners.length && <p className="mt-2 text-ink-soft">Nobody has joined yet. Read the code out, or share it.</p>}
        <ul className="divide-y-2 divide-ink/10">
          {learners.map((l) => <LearnerRow key={l.id} classId={classId} learner={{ id: l.id, name: l.name ?? "Unnamed", extra: l.extra }} />)}
        </ul>
      </section>
      <LeaveClass classId={classId} owner />
    </div>
  );
}

export default function Page({ params }: { params: Promise<{ classId: string }> }) {
  return (
    <Sheet>
        <Suspense fallback={<div role="status" aria-label="Loading" className="skeleton h-64 rounded-3xl" />}><Inner params={params} /></Suspense>
    </Sheet>
  );
}
