"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Summary = { title: string; questionCount: number; totalPoints: number };

/** Choose a file, see what is in it, then import. Nothing is written before the second step. */
export function ImportQuiz() {
  const router = useRouter();
  const [pending, setPending] = useState<{ body: string; summary: Summary } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(body: string, preview: boolean) {
    const res = await fetch(`/api/v1/quizzes/import${preview ? "?preview=1" : ""}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });
    const data = await res.json();
    if (!res.ok) throw new Error([data.error?.message, ...(data.error?.details ?? [])].join(" "));
    return data;
  }

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      setPending(null);
      setError(e instanceof Error ? e.message : "Import failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <label className="inline-flex h-12 cursor-pointer items-center rounded-xl border-2 border-edge bg-paper px-4 font-display font-bold focus-within:outline-3 focus-within:outline-grape">
        Import a quiz file
        <input
          type="file"
          accept=".json,application/json"
          disabled={busy}
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            void run(async () => {
              if (file.size > 1_000_000) throw new Error("That file is larger than 1 MB.");
              const body = await file.text();
              setPending({ body, summary: (await send(body, true)).summary });
            });
          }}
        />
      </label>
      {pending && (
        <p className="font-semibold">
          {pending.summary.title}: {pending.summary.questionCount} questions, {pending.summary.totalPoints} points.{" "}
          <button
            type="button"
            disabled={busy}
            className="underline"
            onClick={() => run(async () => router.push(`/build/${(await send(pending.body, false)).quizId}`))}
          >
            Import as a new draft
          </button>
        </p>
      )}
      {error && <p role="alert" className="text-sm font-semibold">{error}</p>}
    </div>
  );
}
