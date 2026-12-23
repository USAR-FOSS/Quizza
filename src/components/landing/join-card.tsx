"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Six single-digit cells for a room code: auto-advance, paste-aware, then on to /play/[code].
 */
export function JoinCard() {
  const router = useRouter();
  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  const [shake, setShake] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");
  const inputs = useRef<Array<HTMLInputElement | null>>([]);

  const code = digits.join("");
  const complete = code.length === 6;

  function setAt(i: number, v: string) {
    const next = [...digits];
    next[i] = v;
    setDigits(next);
  }

  function handleChange(i: number, raw: string) {
    const v = raw.replace(/\D/g, "");
    if (!v) {
      setAt(i, "");
      return;
    }
    // handle paste of a full code
    if (v.length > 1) {
      const chars = v.slice(0, 6).split("");
      const next = Array(6)
        .fill("")
        .map((_, idx) => chars[idx] ?? "");
      setDigits(next);
      inputs.current[Math.min(chars.length, 5)]?.focus();
      return;
    }
    setAt(i, v);
    if (i < 5) inputs.current[i + 1]?.focus();
  }

  function handleKeyDown(i: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[i] && i > 0) {
      inputs.current[i - 1]?.focus();
    }
    if (e.key === "ArrowLeft" && i > 0) inputs.current[i - 1]?.focus();
    if (e.key === "ArrowRight" && i < 5) inputs.current[i + 1]?.focus();
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!complete) {
      setShake(true);
      setError("Enter the six-digit room code.");
      inputs.current[digits.findIndex((digit) => !digit)]?.focus();
      setTimeout(() => setShake(false), 500);
      return;
    }
    setError("");
    setJoining(true);
    router.push(`/play/${code}`);
  }

  return (
    <motion.form
      onSubmit={submit}
      initial={{ opacity: 0, y: 24 }}
      animate={{
        opacity: 1,
        y: 0,
        x: shake ? [0, -8, 8, -6, 6, 0] : 0,
      }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="w-full max-w-md"
    >
      <h2 className="text-lg font-bold">In a room already? Type its code</h2>

      <div className="mt-3 flex gap-1.5">
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => {
              inputs.current[i] = el;
            }}
            value={d}
            onChange={(e) => handleChange(i, e.target.value)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            onFocus={(event) => event.target.select()}
            onPaste={(event) => {
              event.preventDefault();
              handleChange(i, event.clipboardData.getData("text"));
            }}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            aria-label={`Code digit ${i + 1}`}
            className="h-14 w-full min-w-0 rounded-xl border-2 bg-paper-2 text-center font-mono text-2xl font-bold text-ink caret-grape"
          />
        ))}
        <Button type="submit" disabled={joining} aria-label="Join the room" className="h-14 shrink-0">
          {joining ? <Loader2 className="size-5 animate-spin" /> : "Join"}
        </Button>
      </div>

      {error && (
        <p role="alert" className="mt-3 font-semibold text-grape">
          {error}
        </p>
      )}
    </motion.form>
  );
}
