"use client";

import { useState } from "react";
import { REACTIONS, type Reaction } from "@/lib/reactions";

/** One thumb, one word, on the wall. */
export function Reactions({ code, token }: { code: string; token: string }) {
  const [busy, setBusy] = useState(false);
  async function send(reaction: Reaction) {
    setBusy(true);
    // A missed reaction is not worth an error message.
    await fetch(`/api/v1/sessions/${code}/reactions`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-client-token": token },
      body: JSON.stringify({ reaction }),
    }).catch(() => {});
    setTimeout(() => setBusy(false), 1500);
  }
  return (
    <div role="group" aria-label="React on the big screen" className="mt-6 grid grid-cols-4 gap-2">
      {REACTIONS.map((r) => (
        <button
          key={r}
          type="button"
          disabled={busy}
          onClick={() => send(r)}
          className="min-h-12 rounded-xl border-2 border-edge bg-paper px-1 text-sm font-bold text-ink shadow-pop active:translate-y-1 active:shadow-none disabled:opacity-50"
        >
          {r}
        </button>
      ))}
    </div>
  );
}
