"use client";

import { useCallback, useEffect, useState } from "react";
import type { AudienceQuestion } from "@/lib/qna";

/** Room Q&A. Closed by default; polls only while open. */
export function AudienceQna({ code, hostToken, clientToken }: { code: string; hostToken?: string; clientToken?: string }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AudienceQuestion[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  const call = useCallback(
    async (body?: unknown) => {
      const res = await fetch(`/api/v1/sessions/${code}/qna`, {
        method: body ? "POST" : "GET",
        headers: {
          "content-type": "application/json",
          ...(hostToken ? { authorization: `Bearer ${hostToken}` } : {}),
          ...(clientToken ? { "x-client-token": clientToken } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message ?? "Something went wrong");
      return data;
    },
    [code, hostToken, clientToken],
  );
  const load = useCallback(
    () => call().then((d) => setItems(d.questions)).catch((e: Error) => setError(e.message)),
    [call],
  );
  const send = (body: unknown) =>
    call(body).then(() => { setError(""); return load(); }).catch((e: Error) => setError(e.message));

  useEffect(() => {
    if (!open) return;
    void load();
    const timer = setInterval(load, 4000);
    return () => clearInterval(timer);
  }, [open, load]);

  return (
    <details className="w-full" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer font-bold">Questions from the room</summary>
      {!hostToken && (
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void send({ ask: text }).then(() => setText("")); }}>
          <input aria-label="Ask the host a question" className="min-w-0 flex-1 rounded-xl border-2 border-edge bg-paper px-3 py-2 text-ink" minLength={3} maxLength={200} required value={text} onChange={(e) => setText(e.target.value)} />
          <button className="rounded-xl border-2 border-edge px-4 font-bold">Ask</button>
        </form>
      )}
      <p role="alert" className="text-sm font-semibold">{error}</p>
      <ul className="mt-2 divide-y divide-current/20">
        {items.filter((q) => q.status !== "hidden").map((q) => (
          <li key={q.id} className="flex items-start gap-3 py-2">
            {hostToken ? (
              <b className="w-8 tabular-nums">{q.votes}</b>
            ) : (
              <button type="button" aria-pressed={q.voted} disabled={q.status === "pending"} onClick={() => send({ vote: q.id })} className="rounded-lg border-2 border-edge px-2 font-bold tabular-nums aria-pressed:bg-ink aria-pressed:text-paper disabled:opacity-40" aria-label={`Vote for: ${q.text}`}>
                {q.votes}
              </button>
            )}
            <span className="flex-1">
              {q.text}
              {q.status !== "approved" && <em className="ml-2 text-sm">{q.status === "pending" ? "waiting for the host" : "answered"}</em>}
            </span>
            {hostToken && (
              <span className="flex gap-3 text-sm font-bold underline">
                {q.status === "pending" && <button type="button" onClick={() => send({ moderate: q.id, status: "approved" })}>Show</button>}
                {q.status === "approved" && <button type="button" onClick={() => send({ moderate: q.id, status: "answered" })}>Answered</button>}
                <button type="button" onClick={() => send({ moderate: q.id, status: "hidden" })}>Hide</button>
              </span>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
