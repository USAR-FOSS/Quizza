"use client";
import { Button } from "@/components/ui/button";
import { QuizBuddy } from "@/components/ui/quiz-buddy";

export default function ErrorPage({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <main className="bg-dots page-enter flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <QuizBuddy mood="thinking" className="w-52" />
      <h1 className="headline mt-6 text-5xl sm:text-7xl">
        Couldn’t load this page
      </h1>
      <p className="mt-3 text-ink-soft">
        Try again or return home.
      </p>
      <div className="mt-7 flex gap-4">
        <Button onClick={() => retry()}>Try again</Button>
        <Button href="/" variant="outline">Go home</Button>
      </div>
    </main>
  );
}
