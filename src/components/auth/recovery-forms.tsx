"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { requestPasswordReset, resetPassword, verifyEmail } from "@/lib/actions/account";

const field = "w-full rounded-xl border-2 border-edge bg-paper px-4 py-3 font-semibold text-ink";

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      className="w-full max-w-sm space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await requestPasswordReset({ email });
          setMessage("error" in res ? res.error : "If that address has a password account, a reset link is on its way.");
        });
      }}
    >
      <h1 className="font-display text-3xl font-extrabold">Reset your password</h1>
      <label className="block font-semibold">
        Email
        <input className={field} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <p role="status" className="text-sm font-semibold">{message}</p>
      <Button type="submit" disabled={pending}>Send reset link</Button>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  if (done)
    return (
      <p className="font-semibold">
        Password changed. <Link className="underline" href="/login">Sign in</Link>
      </p>
    );
  return (
    <form
      className="w-full max-w-sm space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await resetPassword({ token, password });
          if ("error" in res) setError(res.error);
          else setDone(true);
        });
      }}
    >
      <h1 className="font-display text-3xl font-extrabold">Choose a new password</h1>
      <label className="block font-semibold">
        New password
        <input className={field} type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      <p role="alert" className="text-sm font-semibold">{error}</p>
      <Button type="submit" disabled={pending}>Change password</Button>
    </form>
  );
}

/** A button, not a page load: mail scanners that open links must not consume the token. */
export function VerifyForm({ token }: { token: string }) {
  const [state, setState] = useState<"idle" | "ok" | "bad">("idle");
  const [pending, start] = useTransition();
  if (state === "ok") return <p className="font-semibold">Email confirmed.</p>;
  if (state === "bad") return <p className="font-semibold">This link has expired or was already used.</p>;
  return (
    <Button type="button" disabled={pending} onClick={() => start(async () => setState((await verifyEmail(token)) ? "ok" : "bad"))}>
      Confirm my email
    </Button>
  );
}
