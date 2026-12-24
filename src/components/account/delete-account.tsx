"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { deleteAccount } from "@/lib/actions/account";
import { useTypedForm } from "@/lib/use-typed-form";

export function DeleteAccount({ hasPassword }: { hasPassword: boolean }) {
  const { ref, ready } = useTypedForm();
  const [proof, setProof] = useState("");
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      ref={ref}
      className="panel mt-6"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await deleteAccount(proof);
          if ("error" in res) return setMessage(res.error);
          router.replace("/");
          router.refresh();
        });
      }}
    >
      <h2 className="font-display text-2xl font-extrabold">Delete your account</h2>
      <p className="mt-1 text-ink-soft">
        Your quizzes, their rooms and results, and your classes are deleted for good. Scores you earned in other people&apos;s
        rooms stay there without your name. Export any quiz you want to keep first.
      </p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="min-w-52 flex-1 font-semibold">
          {hasPassword ? "Password for this account" : "Type delete to confirm"}
          <input className="field" type={hasPassword ? "password" : "text"} autoComplete={hasPassword ? "current-password" : "off"} required value={proof} onChange={(e) => setProof(e.target.value)} />
        </label>
        <Button type="submit" variant="outline" disabled={!ready || pending}>Delete my account</Button>
      </div>
      <p role="status" className="mt-3 text-sm font-semibold">{message}</p>
    </form>
  );
}
