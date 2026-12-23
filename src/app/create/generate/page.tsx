import { Suspense } from "react";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { Generator } from "@/components/ai/generator";
import { Navbar } from "@/components/site/navbar";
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
      <main className="mx-auto w-full max-w-xl flex-1 px-5 py-10">
        <h1 className="mb-8 font-display text-4xl font-extrabold">Draft a quiz with your own model</h1>
        <Suspense fallback={<p>Loading</p>}><Inner /></Suspense>
      </main>
    </>
  );
}
