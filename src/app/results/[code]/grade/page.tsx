import { Suspense } from "react";
import { redirect } from "next/navigation";
import { GradeForm } from "@/components/classes/classroom";
import { Sheet } from "@/components/site/page";
import { getCurrentUser } from "@/lib/auth";
import { openTextAnswers } from "@/lib/gradebook";

export const metadata = { title: "Mark open answers - quizza" };

async function Inner({ params }: { params: Promise<{ code: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  // Assignment links carry the session id here.
  const rows = await openTextAnswers(user.id, (await params).code);
  if (!rows.length) return <div className="panel"><p>No open-text answers to mark.</p></div>;
  return (
    <ul className="space-y-4">
      {rows.map((r) => (
        <li key={r.answerId} className="panel">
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
    <Sheet>
        <h1 className="headline mb-10 text-6xl sm:text-7xl">Mark open answers</h1>
        <Suspense fallback={<div role="status" aria-label="Loading" className="skeleton h-64 rounded-3xl" />}><Inner params={params} /></Suspense>
    </Sheet>
  );
}
