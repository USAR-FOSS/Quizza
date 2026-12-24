import { Suspense } from "react";
import { redirect } from "next/navigation";
import { and, desc, eq, isNull } from "drizzle-orm";
import { DeleteAccount } from "@/components/account/delete-account";
import { Integrations } from "@/components/account/integrations";
import { Unlink } from "@/components/account/unlink";
import { Sheet } from "@/components/site/page";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiTokens, webhooks } from "@/lib/db/schema";

export const metadata = { title: "Account - quizza" };

async function Inner() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account/integrations");
  const [tokens, hooks] = await Promise.all([
    db.select().from(apiTokens).where(and(eq(apiTokens.ownerId, user.id), isNull(apiTokens.revokedAt))).orderBy(desc(apiTokens.createdAt)),
    db.select({ id: webhooks.id, url: webhooks.url, lastStatus: webhooks.lastStatus }).from(webhooks).where(eq(webhooks.ownerId, user.id)),
  ]);
  const day = (d: Date) => d.toISOString().slice(0, 10);
  return (
    <>
    <Integrations
      hooks={hooks}
      tokens={tokens.map((t) => ({ id: t.id, name: t.name, scopes: t.scopes, expires: day(t.expiresAt), lastUsed: t.lastUsedAt ? day(t.lastUsedAt) : null }))}
    />
    {user.subject && <Unlink />}
    <DeleteAccount hasPassword={Boolean(user.passwordHash)} />
    </>
  );
}

export default function Page() {
  return (
    <Sheet>
        <h1 className="headline mb-10 text-6xl sm:text-7xl">Account</h1>
        <Suspense fallback={<div role="status" aria-label="Loading" className="skeleton h-64 rounded-3xl" />}><Inner /></Suspense>
    </Sheet>
  );
}
