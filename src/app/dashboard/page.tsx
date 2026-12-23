import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { desc, eq, sql } from "drizzle-orm";
import { ArrowUpRight, Plus } from "lucide-react";
import { db } from "@/lib/db";
import { quizzes, sessions } from "@/lib/db/schema";
import { getCurrentUser, isUserAdmin, oidcEnabled } from "@/lib/auth";
import { Navbar } from "@/components/site/navbar";
import { Footer } from "@/components/site/footer";
import { ImportQuiz } from "@/components/dashboard/import-quiz";
import { QuizLibrary } from "@/components/dashboard/quiz-library";
import { EndSession } from "@/components/dashboard/end-session";
import { formatJoinCode } from "@/lib/codes";

export const metadata = { title: "Your quiz corner · Quizza" };

async function Inner() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/dashboard");
  const [rows, recentSessions] = await Promise.all([
    db.query.quizzes.findMany({
      where: eq(quizzes.ownerId, user.id),
      orderBy: desc(quizzes.updatedAt),
      with: { questions: { columns: { id: true } } },
    }),
    db
      .select({
        id: sessions.id,
        code: sessions.code,
        mode: sessions.mode,
        status: sessions.status,
        active: sql<boolean>`${sessions.status} <> 'ended' AND (${sessions.closesAt} IS NULL OR ${sessions.closesAt} > now())`,
        title: quizzes.title,
        createdAt: sessions.createdAt,
      })
      .from(sessions)
      .innerJoin(quizzes, eq(sessions.quizId, quizzes.id))
      .where(eq(quizzes.ownerId, user.id))
      .orderBy(desc(sessions.createdAt))
      .limit(8),
  ]);
  const active = (s: (typeof recentSessions)[number]) => s.active;
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4 border-b-4 border-ink pb-4">
        <div>
          <h1 className="stencil text-6xl sm:text-8xl">Your quizzes</h1>
          <p className="mt-2 font-semibold text-ink-soft">
            {rows.length} {rows.length === 1 ? "quiz" : "quizzes"}, {rows.reduce((total, q) => total + q.questions.length, 0)} questions,{" "}
            {recentSessions.filter(active).length} rooms open now
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ImportQuiz />
          <Link
            href="/create"
            className="inline-flex h-12 items-center gap-2 rounded-xl border-2 border-edge bg-grape px-5 font-display font-bold text-paper shadow-pop transition-transform hover:-translate-y-0.5"
          >
            <Plus className="size-4" />
            New quiz
          </Link>
        </div>
      </header>
      <p className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm font-semibold">
        <Link href="/classes" className="underline">Classes and assignments</Link>
        <a href="/account/integrations" className="underline">API tokens and webhooks</a>
        {isUserAdmin(user) && <Link href="/admin" className="underline">Admin</Link>}
        {oidcEnabled() && !user.subject && (
          <a href="/api/v1/auth/oidc/start?link=1" className="underline">Link your FOSSClub sign-in</a>
        )}
      </p>
      <QuizLibrary
        quizzes={rows.map((q) => ({
          id: q.id,
          title: q.title,
          coverIcon: q.coverIcon,
          theme: q.theme,
          coverImage: q.settings.coverImage,
          iconImage: q.settings.iconImage,
          questionCount: q.questions.length,
          updatedAt: q.updatedAt.toISOString(),
        }))}
      />
      {recentSessions.length > 0 && (
        <section className="mt-12">
          <h2 className="font-display text-xl font-bold">Recently played</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Pick up an active room, revisit the results, or download your data.
          </p>
          <div className="mt-5 divide-y divide-ink/10 overflow-hidden rounded-2xl border border-ink/15 bg-paper">
            {recentSessions.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 p-5"
              >
                <div className="min-w-0">
                  <h3 className="truncate font-display font-bold">{s.title}</h3>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                    <span
                      className={`rounded-full px-2 py-0.5 font-semibold ${active(s) ? "bg-mint/20" : "bg-ink/5"}`}
                    >
                      {active(s)
                        ? s.mode === "live"
                          ? "Live room"
                          : "Scheduled window"
                        : "Finished"}
                    </span>
                    <span className="font-mono">{formatJoinCode(s.code)}</span>
                    <span>
                      {s.createdAt.toLocaleDateString("en", {
                        month: "short",
                        day: "numeric",
                        timeZone: "UTC",
                      })}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  {active(s) && s.mode === "live" && (
                    <Link
                      href={`/host/${s.code}`}
                      className="text-sm font-bold text-grape"
                    >
                      Resume hosting
                    </Link>
                  )}
                  <Link
                    href={`/results/${s.id}`}
                    className="inline-flex items-center gap-1 text-sm font-bold"
                  >
                    Results
                    <ArrowUpRight className="size-4" />
                  </Link>
                  {active(s) && <EndSession code={s.code} />}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

export default function DashboardPage() {
  return (
    <>
      <Navbar />
      <main className="page-enter mx-auto w-full max-w-6xl flex-1 px-5 py-9 sm:px-8">
        <Suspense fallback={<DashboardSkeleton />}>
          <Inner />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading your quiz collection" className="space-y-4">
      <div className="skeleton h-28 rounded-2xl" />
      <div className="skeleton h-32 rounded-2xl" />
      <div className="skeleton h-32 rounded-2xl" />
    </div>
  );
}
