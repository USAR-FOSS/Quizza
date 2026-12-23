import { Suspense } from "react";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { Generator } from "@/components/ai/generator";
import { Sheet } from "@/components/site/page";
import { QuizBuddy } from "@/components/ui/quiz-buddy";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { aiSettings } from "@/lib/db/schema";
import type { Provider } from "@/lib/ai/providers";

export const metadata = { title: "Generate a quiz - quizza" };
// Model calls can take a couple of minutes.
export const maxDuration = 200;

async function Inner() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/create/generate");
  const row = await db.query.aiSettings.findFirst({ where: eq(aiSettings.ownerId, user.id) });
  return (
    <Generator
      saved={row ? { provider: row.provider as Provider, model: row.model, baseUrl: row.baseUrl, keyHint: row.keyHint } : null}
    />
  );
}

export default function Page() {
  return (
    <Sheet className="grid max-w-6xl items-start gap-10 lg:grid-cols-[1fr_1.35fr]">
        <section className="lg:sticky lg:top-28">
          <h1 className="headline text-6xl sm:text-7xl">Tell it what to ask about</h1>
          <p className="mt-5 max-w-md text-lg">
            Give your own model a topic, a description, or something to read. It writes a private draft for you to edit.
          </p>
          <p className="mt-3 max-w-md text-ink-soft">
            With notes, a PDF or links, questions stay inside them and each keeps the sentence it came from. With only a topic the model works from memory, so check those answers harder.
          </p>
          <QuizBuddy className="mt-6 hidden w-44 lg:block" mood="thinking" />
        </section>
        <section className="panel">
          <Suspense fallback={<div role="status" aria-label="Loading" className="skeleton h-96 rounded-2xl" />}><Inner /></Suspense>
        </section>
    </Sheet>
  );
}
