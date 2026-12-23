import { Suspense } from "react";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { Generator } from "@/components/ai/generator";
import { Navbar } from "@/components/site/navbar";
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
    <>
      <Navbar />
      <main className="mx-auto grid w-full max-w-6xl flex-1 items-start gap-8 px-5 py-9 lg:grid-cols-[1fr_1.1fr]">
        <section className="rounded-3xl border-2 border-ink bg-[#f2b705] p-6 text-[#1c1305] sm:p-8">
          <h1 className="stencil text-6xl sm:text-7xl">Notes in, questions out</h1>
          <p className="mt-4 max-w-md text-lg font-semibold">
            Paste a lesson or upload a PDF. Your own model writes a draft, and each question keeps the sentence it came from so you can check it.
          </p>
          <QuizBuddy className="mt-6 w-40" mood="thinking" />
        </section>
        <section className="rounded-3xl border-2 border-ink bg-paper p-5 shadow-pop sm:p-8">
          <Suspense fallback={<p>Loading</p>}><Inner /></Suspense>
        </section>
      </main>
    </>
  );
}
