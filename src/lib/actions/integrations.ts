"use server";

import { randomBytes } from "node:crypto";
import { and, count, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { apiTokens, webhooks } from "@/lib/db/schema";
import { hashToken } from "@/lib/account-tokens";
import { API_SCOPES, newApiToken } from "@/lib/api-tokens";
import { getCurrentUser } from "@/lib/auth";
import { seal } from "@/lib/secret-box";
import { isSafeWebhookUrl } from "@/lib/webhooks";

const MAX_EACH = 10;

async function userId(): Promise<string> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Sign in first.");
  return user.id;
}

/** The token is returned once and never stored in readable form. */
export async function createApiToken(input: unknown): Promise<{ token: string } | { error: string }> {
  const owner = await userId();
  const parsed = z
    .object({ name: z.string().trim().min(1).max(60), scopes: z.array(z.enum(API_SCOPES)).min(1), days: z.number().int().min(1).max(365) })
    .safeParse(input);
  if (!parsed.success) return { error: "Name the token and choose at least one permission." };
  const [{ n }] = await db.select({ n: count() }).from(apiTokens).where(and(eq(apiTokens.ownerId, owner), isNull(apiTokens.revokedAt)));
  if (n >= MAX_EACH) return { error: "Revoke an old token first." };
  const token = newApiToken();
  await db.insert(apiTokens).values({
    ownerId: owner,
    name: parsed.data.name,
    scopes: parsed.data.scopes,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + parsed.data.days * 86_400_000),
  });
  revalidatePath("/account/integrations");
  return { token };
}

export async function revokeApiToken(id: string): Promise<void> {
  const owner = await userId();
  await db.update(apiTokens).set({ revokedAt: new Date() }).where(and(eq(apiTokens.id, z.string().uuid().parse(id)), eq(apiTokens.ownerId, owner)));
  revalidatePath("/account/integrations");
}

export async function createWebhook(url: string): Promise<{ secret: string } | { error: string }> {
  const owner = await userId();
  const target = String(url).trim();
  const allowPrivate = process.env.ALLOW_PRIVATE_WEBHOOK_URLS === "true";
  if (target.length > 500 || !isSafeWebhookUrl(target, allowPrivate) || (!allowPrivate && !target.startsWith("https://")))
    return { error: "Use a public https address." };
  const [{ n }] = await db.select({ n: count() }).from(webhooks).where(eq(webhooks.ownerId, owner));
  if (n >= MAX_EACH) return { error: "Remove an old endpoint first." };
  const secret = `whsec_${randomBytes(32).toString("base64url")}`;
  await db.insert(webhooks).values({ ownerId: owner, url: target, sealedSecret: seal(secret, "webhook") });
  revalidatePath("/account/integrations");
  return { secret };
}

export async function deleteWebhook(id: string): Promise<void> {
  const owner = await userId();
  await db.delete(webhooks).where(and(eq(webhooks.id, z.string().uuid().parse(id)), eq(webhooks.ownerId, owner)));
  revalidatePath("/account/integrations");
}
