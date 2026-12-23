"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTypedForm } from "@/lib/use-typed-form";

/** One box for the six digits on the wall. It forgives spaces and a pasted link. */
export function JoinCode() {
  const router = useRouter();
  const { ref, ready } = useTypedForm();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  return (
    <form
      ref={ref}
      id="join-room"
      className="w-full max-w-sm"
      onSubmit={(e) => {
        e.preventDefault();
        if (code.length < 6) return setError("Enter the six digits on the host's screen.");
        start(() => router.push(`/play/${code}`));
      }}
    >
      <div className="flex rounded-2xl border-2 border-ink bg-white focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-grape">
        <input
          aria-label="Room code"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "join-error" : undefined}
          inputMode="numeric"
          autoComplete="off"
          placeholder="Room code"
          value={code && `${code.slice(0, 3)} ${code.slice(3)}`.trim()}
          onChange={(e) => {
            setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
            setError("");
          }}
          className="h-13 w-full min-w-0 flex-1 bg-transparent px-5 font-display text-xl font-bold tabular-nums tracking-wide outline-none placeholder:tracking-normal placeholder:text-ink-soft focus-visible:outline-none"
        />
        <button type="submit" disabled={!ready || pending} className="m-1 rounded-xl px-5 font-display text-lg font-bold text-grape transition-colors hover:bg-grape-tint">
          {pending ? "Joining" : "Join"}
        </button>
      </div>
      {error && <p id="join-error" role="alert" className="mt-2 text-sm font-semibold">{error}</p>}
    </form>
  );
}
