"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { loginAction, registerAction } from "@/lib/actions/auth";
import { GithubIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { useTypedForm } from "@/lib/use-typed-form";

const ERROR_TEXT: Record<string, string> = {
  oidc_unavailable: "FOSSClub sign-in is not configured on this instance.",
  oidc_state: "Sign-in could not be verified. Please try again.",
  oidc_nonce: "Sign-in could not be verified. Please try again.",
  oidc_token: "FOSSClub did not accept the sign-in. Please try again.",
  oidc_verify: "Could not verify the FOSSClub token.",
  oidc_email_unverified: "FOSSClub must verify your email address before you can sign in here.",
  oidc_link: "Linking did not finish. Sign in with your password and try again.",
  oidc_account_conflict: "This email already belongs to another account. Use its original sign-in method or contact the instance operator.",
  reauth: "Sign in again first, then link FOSSClub.",
  oidc_error: "Something went wrong completing sign-in. Please try again.",
};

export function AuthForm({
  initialError,
  next,
  oidcAvailable = false,
}: {
  initialError?: string;
  next?: string;
  oidcAvailable?: boolean;
}) {
  const router = useRouter();
  const { ref, ready } = useTypedForm();
  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState(
    initialError ? (ERROR_TEXT[initialError] ?? "Sign-in failed.") : "",
  );
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    start(async () => {
      try {
        const res =
          mode === "signin"
            ? await loginAction({ email, password })
            : await registerAction({ email, password, name });
        if ("error" in res) {
          setError(res.error);
        } else {
          router.push(next ?? "/dashboard");
          router.refresh();
        }
      } catch {
        setError("Couldn’t reach the server. Please try again.");
      }
    });
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="w-full max-w-md rounded-3xl border-2 border-edge bg-white p-7 shadow-pop-lg sm:p-9"
    >
      <h1 className="mb-5 font-display text-3xl font-extrabold tracking-tight">
        {mode === "signin" ? "Sign in to host" : "Create a host account"}
      </h1>
      <div className="flex rounded-2xl border-2 border-edge bg-paper-2 p-1">
        {(["signin", "register"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={cn(
              "flex-1 rounded-xl py-2 font-display text-sm font-bold transition-colors",
              mode === m ? "bg-grape text-white" : "text-ink-soft",
            )}
          >
            {m === "signin" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>

      <form ref={ref} onSubmit={submit} className="mt-5 space-y-3">
        {mode === "register" && (
          <input
            aria-label="Name"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name (optional)"
            maxLength={80}
            className="field"
          />
        )}
        <input
          type="email"
          aria-label="Email address"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "auth-error-region" : undefined}
          className="field"
        />
        <input
          type="password"
          aria-label="Password"
          autoComplete={
            mode === "register" ? "new-password" : "current-password"
          }
          minLength={mode === "register" ? 8 : 1}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={
            mode === "register" ? "Password (8+ characters)" : "Password"
          }
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "auth-error-region" : undefined}
          className="field"
        />

        <div
          id="auth-error-region"
          role="alert"
          aria-live="assertive"
          aria-atomic="true"
          className={cn(
            error
              ? "rounded-xl border-2 border-coral bg-coral/10 p-3 text-center text-sm font-semibold text-ink"
              : "sr-only",
          )}
        >
          {error}
        </div>

        <button
          type="submit"
          disabled={!ready || pending}
          className="flex h-12 w-full items-center justify-center rounded-2xl border-2 border-edge bg-grape font-display font-bold text-white shadow-pop transition-transform hover:-translate-y-0.5 active:translate-y-[2px] active:shadow-none disabled:opacity-50"
        >
          {pending
            ? "Please wait"
            : mode === "signin"
              ? "Sign in"
              : "Create account"}
        </button>
        <Link href="/account/forgot" className="block pt-2 text-center text-sm font-semibold underline">Forgot your password?</Link>
      </form>

      {oidcAvailable && (
        <>
          <div className="my-5 flex items-center gap-3 text-sm text-ink-soft">
            <span className="h-px flex-1 bg-ink/15" />
            or
            <span className="h-px flex-1 bg-ink/15" />
          </div>
          <a
            href={`/api/v1/auth/oidc/start${next ? `?next=${encodeURIComponent(next)}` : ""}`}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-edge bg-paper font-display font-bold text-ink shadow-pop transition-transform hover:-translate-y-0.5"
          >
            <GithubIcon className="size-5" />
            Continue with FOSSClub
          </a>
        </>
      )}
      <p className="mt-5 text-center text-xs leading-relaxed text-ink-soft">
        Here to play? <Link href="/#join-room" className="font-semibold underline">Enter a room code</Link>. No account needed.
      </p>
    </motion.div>
  );
}
