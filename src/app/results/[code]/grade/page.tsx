import { Suspense } from "react";
import { redirect } from "next/navigation";
import { GradeForm } from "@/components/classes/classroom";
import { Navbar } from "@/components/site/navbar";
import { getCurrentUser } from "@/lib/auth";
import { openTextAnswers } from "@/lib/gradebook";

async function Inner({ params }: { params: Promise<{ code: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  // Assignment links carry the session id here.
  const rows = await openTextAnswers(user.id, (await params).code);
  if (!rows.length) return <p>No open-text answers to mark.</p>;
  return (
    <ul className="space-y-8">
      {rows.map((r) => (
        <li key={r.answerId}>
          <p className="text-sm text-ink-soft">{r.prompt}</p>
          <p><b>{r.nickname}:</b> {r.text}</p>
          <GradeForm answerId={r.answerId} points={r.points} max={r.maxPoints} feedback={r.feedback ?? ""} rubric={r.settings.rubric ?? []} />
        </li>
      ))}
    </ul>
  );
}

export default function Page({ params }: { params: Promise<{ code: string }> }) {
  return (
    <>
      <Navbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-10">
        <h1 className="mb-8 font-display text-4xl font-extrabold">Mark open answers</h1>
        <Suspense fallback={<p>Loading</p>}><Inner params={params} /></Suspense>
      </main>
    </>
  );
}
