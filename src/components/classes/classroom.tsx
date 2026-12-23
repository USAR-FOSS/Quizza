"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { assignQuiz, createClass, deleteClass, gradeAnswer, joinClass, leaveClass, rotateClassCode, setLearner } from "@/lib/actions/classes";
import { formatScheduledTimestamp } from "@/lib/format-time";
import { useTypedForm } from "@/lib/use-typed-form";

type Result = { ok: true } | { error: string };

function useAction() {
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const run = (task: () => Promise<Result | void>, done = "") =>
    start(async () => {
      try {
        const res = await task();
        setMessage(res && "error" in res ? res.error : done);
      } catch {
        setMessage("That did not work. Try again.");
      }
    });
  return { message, pending, run };
}

export function ClassForm({ kind }: { kind: "create" | "join" }) {
  const { ref, ready } = useTypedForm();
  const [value, setValue] = useState("");
  const { message, pending, run } = useAction();
  const label = kind === "create" ? "Class name" : "Class code";
  return (
    <form
      ref={ref}
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => (kind === "create" ? createClass(value) : joinClass(value)), kind === "create" ? "Class created." : "You joined the class.");
      }}
    >
      <label className="min-w-52 flex-1 font-semibold">{label}<input className="field" required value={value} onChange={(e) => setValue(e.target.value)} /></label>
      <Button type="submit" disabled={!ready || pending}>{kind === "create" ? "Create class" : "Join class"}</Button>
      {message && <p role="status" className="w-full text-sm font-semibold">{message}</p>}
    </form>
  );
}

export function LeaveClass({ classId, owner }: { classId: string; owner?: boolean }) {
  const { run } = useAction();
  return (
    <button
      type="button"
      className="text-sm font-semibold underline"
      onClick={() => {
        if (window.confirm(owner ? "Delete this class and close its assignments?" : "Leave this class?"))
          run(() => (owner ? deleteClass(classId) : leaveClass(classId)));
      }}
    >
      {owner ? "Delete class" : "Leave"}
    </button>
  );
}

export function LearnerRow({ classId, learner }: { classId: string; learner: { id: string; name: string; extra: number } }) {
  const [extra, setExtra] = useState(learner.extra);
  const { message, run } = useAction();
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <b className="min-w-40 flex-1">{learner.name}</b>
      <label className="text-sm font-semibold">
        Extra time %
        <input type="number" min={0} max={200} className="field ml-2 mt-0 inline-block w-20 px-2 py-1" value={extra}
          onChange={(e) => setExtra(Number(e.target.value))} onBlur={() => run(() => setLearner(classId, learner.id, extra), "Saved")} />
      </label>
      <button type="button" className="text-sm font-semibold underline" onClick={() => run(() => setLearner(classId, learner.id, null))}>Remove</button>
      <span role="status" className="text-sm">{message}</span>
    </li>
  );
}

/** The code to read out, and a way to retire it when it has travelled too far. */
export function ClassCode({ classId, code, expires }: { classId: string; code: string; expires: string | null }) {
  const [pending, start] = useTransition();
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-lg">
      <span>Learners join with the code</span>
      <code className="rounded-xl border-2 border-ink bg-lime px-3 py-1 font-mono font-bold">{code}</code>
      {expires && <span className="text-sm text-ink-soft">until <LocalTime iso={expires} /></span>}
      <button type="button" disabled={pending} className="text-sm font-semibold underline underline-offset-4"
        onClick={() => { if (window.confirm("Replace the code? The old one stops working. People already in the class stay.")) start(() => rotateClassCode(classId)); }}>
        Replace code
      </button>
    </div>
  );
}

const never = () => () => {};
/** In the reader's own time zone, once the browser is there to say which. */
export function LocalTime({ iso }: { iso: string }) {
  return useSyncExternalStore(never, () => formatScheduledTimestamp(iso), () => `${iso.slice(0, 16).replace("T", " ")} UTC`);
}

export function AssignForm({ classId, quizzes }: { classId: string; quizzes: { id: string; title: string }[] }) {
  const { ref, ready } = useTypedForm();
  const [quizId, setQuizId] = useState(quizzes[0]?.id ?? "");
  const [due, setDue] = useState("");
  const [lateDays, setLateDays] = useState(0);
  const { message, pending, run } = useAction();
  if (!quizzes.length) return <p><Link href="/create" className="font-semibold underline">Build a quiz</Link> first, then assign it here.</p>;
  return (
    <form
      ref={ref}
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => assignQuiz({ classId, quizId, lateDays, dueAt: new Date(due).toISOString() }), "Assigned.");
      }}
    >
      <label className="min-w-52 flex-1 font-semibold">Quiz<select className="field" value={quizId} onChange={(e) => setQuizId(e.target.value)}>{quizzes.map((q) => <option key={q.id} value={q.id}>{q.title}</option>)}</select></label>
      <label className="font-semibold">Due<input type="datetime-local" required className="field" value={due} onChange={(e) => setDue(e.target.value)} /></label>
      <label className="font-semibold">Accept late for (days)<input type="number" min={0} max={30} className="field" value={lateDays} onChange={(e) => setLateDays(Number(e.target.value))} /></label>
      <Button type="submit" disabled={!ready || pending}>Assign</Button>
      {message && <p role="status" className="w-full text-sm font-semibold">{message}</p>}
    </form>
  );
}

export function GradeForm({ answerId, points, max, feedback, rubric }: { answerId: string; points: number; max: number; feedback: string; rubric: { label: string; points: number }[] }) {
  const { ref, ready } = useTypedForm();
  const [value, setValue] = useState(points);
  const [note, setNote] = useState(feedback);
  const [met, setMet] = useState<boolean[]>([]);
  const { message, pending, run } = useAction();
  return (
    <form ref={ref} className="mt-2 space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => gradeAnswer({ answerId, points: value, feedback: note }), "Saved."); }}>
      {rubric.map((r, i) => (
        <label key={i} className="flex gap-2 text-sm">
          <input type="checkbox" checked={met[i] ?? false} onChange={(e) => {
            const next = [...met];
            next[i] = e.target.checked;
            setMet(next);
            setValue(Math.min(max, rubric.reduce((sum, c, j) => sum + (next[j] ? c.points : 0), 0)));
          }} />
          {r.label} ({r.points})
        </label>
      ))}
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm font-semibold">Points of {max}<input type="number" min={0} max={max} className="field w-28" value={value} onChange={(e) => setValue(Number(e.target.value))} /></label>
        <label className="min-w-52 flex-1 text-sm font-semibold">Feedback<input maxLength={500} className="field" value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <Button type="submit" disabled={!ready || pending}>Save mark</Button>
        <span role="status" className="text-sm">{message}</span>
      </div>
    </form>
  );
}
