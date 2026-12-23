"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { requestPasswordReset, resetPassword, verifyEmail } from "@/lib/actions/account";
import { useTypedForm } from "@/lib/use-typed-form";

const card = "w-full max-w-md rounded-3xl border-2 border-edge bg-white p-7 shadow-pop-lg sm:p-9";

export function ForgotForm() {
  const { ref, ready } = useTypedForm();
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      ref={ref}
      className={`${card} space-y-4`}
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
        <input className="field" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <p role="status" className="text-sm font-semibold">{message}</p>
      <div className="flex flex-wrap items-center gap-5">
        <Button type="submit" disabled={!ready || pending}>{pending ? "Sending" : "Send reset link"}</Button>
        <Link href="/login" className="font-semibold underline underline-offset-4">Back to sign in</Link>
      </div>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const { ref, ready } = useTypedForm();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  if (done)
    return (
      <div className={card}>
        <h1 className="font-display text-3xl font-extrabold">Password changed</h1>
        <Button href="/login" className="mt-6">Sign in</Button>
      </div>
    );
  return (
    <form
      ref={ref}
      className={`${card} space-y-4`}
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
        <input className="field" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      <p role="alert" className="text-sm font-semibold">{error}</p>
      <Button type="submit" disabled={!ready || pending}>Change password</Button>
    </form>
  );
}

/** A button, not a page load: mail scanners that open links must not consume the token. */
export function VerifyForm({ token }: { token: string }) {
  const [state, setState] = useState<"idle" | "ok" | "bad">("idle");
  const [pending, start] = useTransition();
  if (state === "ok") return <div className={card}><h1 className="font-display text-3xl font-extrabold">Email confirmed</h1><Button href="/dashboard" className="mt-6">Go to your quizzes</Button></div>;
  if (state === "bad") return <div className={card}><h1 className="font-display text-3xl font-extrabold">This link has expired</h1><p className="mt-2">It may already have been used. If your email is confirmed you can sign in as usual.</p><Button href="/login" className="mt-6">Sign in</Button></div>;
  return (
    <div className={card}>
      <h1 className="font-display text-3xl font-extrabold">Confirm your email</h1>
      <p className="mt-2 text-ink-soft">So you can recover this account if you lose the password.</p>
      <Button type="button" className="mt-6" disabled={pending} onClick={() => start(async () => setState((await verifyEmail(token)) ? "ok" : "bad"))}>
        Confirm my email
      </Button>
    </div>
  );
}
