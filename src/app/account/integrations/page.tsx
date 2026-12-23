import { Suspense } from "react";
import { redirect } from "next/navigation";
import { and, desc, eq, isNull } from "drizzle-orm";
import { Integrations } from "@/components/account/integrations";
import { Navbar } from "@/components/site/navbar";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiTokens, webhooks } from "@/lib/db/schema";

async function Inner() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account/integrations");
  const [tokens, hooks] = await Promise.all([
    db.select().from(apiTokens).where(and(eq(apiTokens.ownerId, user.id), isNull(apiTokens.revokedAt))).orderBy(desc(apiTokens.createdAt)),
    db.select({ id: webhooks.id, url: webhooks.url, lastStatus: webhooks.lastStatus }).from(webhooks).where(eq(webhooks.ownerId, user.id)),
  ]);
  const day = (d: Date) => d.toISOString().slice(0, 10);
  return (
    <Integrations
      hooks={hooks}
      tokens={tokens.map((t) => ({ id: t.id, name: t.name, scopes: t.scopes, expires: day(t.expiresAt), lastUsed: t.lastUsedAt ? day(t.lastUsedAt) : null }))}
    />
  );
}

export default function Page() {
  return (
    <>
      <Navbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-10">
        <h1 className="stencil border-b-4 border-ink pb-3 text-6xl sm:text-7xl">Integrations</h1>
        <Suspense fallback={<p>Loading</p>}><Inner /></Suspense>
      </main>
    </>
  );
}
