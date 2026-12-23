"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { unlinkSignIn } from "@/lib/actions/account";
import { useTypedForm } from "@/lib/use-typed-form";

export function Unlink() {
  const { ref, ready } = useTypedForm();
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      ref={ref}
      className="panel mt-6"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await unlinkSignIn(password);
          setMessage("error" in res ? res.error : "FOSSClub is unlinked. Use your password from now on.");
        });
      }}
    >
      <h2 className="font-display text-2xl font-extrabold">FOSSClub sign-in</h2>
      <p className="mt-1 text-ink-soft">Linked to this account. Unlinking signs out your other devices.</p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="min-w-52 flex-1 font-semibold">
          Your password
          <input className="field" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <Button type="submit" variant="outline" disabled={!ready || pending}>Unlink FOSSClub</Button>
      </div>
      <p role="status" className="mt-3 text-sm font-semibold">{message}</p>
    </form>
  );
}
