import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { QuizBuddy } from "@/components/ui/quiz-buddy";
import { redirect } from "next/navigation";
import { LoadingState } from "@/components/ui/loading-state";
import { Room } from "@/components/site/page";
import { NewQuizForm } from "@/components/builder/new-quiz-form";
import { getCurrentUser } from "@/lib/auth";

export const metadata = { title: "Create a quiz - quizza" };

async function Gate() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <div className="flex w-full max-w-xl flex-col items-center gap-4">
      <Link href="/create/generate" className="group flex w-full max-w-lg items-center gap-4 rounded-3xl border-2 border-ink bg-lime-tint p-4 pr-6 transition-colors hover:bg-lime">
        <QuizBuddy mood="thinking" className="w-16 shrink-0" />
        <span className="flex-1">
          <b className="block text-lg">Have AI draft it</b>
          <span className="text-sm text-ink-soft">From a topic, a description, notes, a PDF or links. Uses your own key.</span>
        </span>
        <ArrowRight aria-hidden="true" className="size-5 transition-transform group-hover:translate-x-1" />
      </Link>
      <NewQuizForm />
    </div>
  );
}

export default function CreatePage() {
  return (
    <Room>
        <Suspense
          fallback={<LoadingState label="Making room for your next idea…" />}
        >
          <Gate />
        </Suspense>
    </Room>
  );
}
