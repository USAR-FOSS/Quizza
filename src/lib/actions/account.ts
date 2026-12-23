"use server";

import { eq, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { hashPassword } from "@/lib/auth";
import { issueAccountToken, redeemAccountToken } from "@/lib/account-tokens";
import { ipFromHeaders } from "@/lib/client-ip";
import { mailEnabled, sendMail } from "@/lib/mail";
import { rateLimit } from "@/lib/rate-limit";

type Result = { ok: true } | { error: string };

const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");

/** Always reports success for a well-formed address, so it cannot be used to list accounts. */
export async function requestPasswordReset(input: unknown): Promise<Result> {
  const parsed = z.object({ email: z.string().email().max(160) }).safeParse(input);
  if (!parsed.success) return { error: "Enter a valid email address." };
  if (!mailEnabled()) return { error: "This server cannot send email. Ask whoever runs it to reset your password." };
  const email = parsed.data.email.toLowerCase();
  const ip = ipFromHeaders(await headers());
  if (!(await rateLimit(`reset:${ip}`, 10, 60_000)).ok || !(await rateLimit(`reset:${email}`, 3, 600_000)).ok)
    return { error: "Too many attempts. Wait a few minutes." };

  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (user?.passwordHash) {
    const token = await issueAccountToken(user.id, "reset_password");
    await sendMail(
      email,
      "Reset your Quizza password",
      `Set a new password within 30 minutes:\n${appUrl()}/account/reset?token=${token}\n\nIf you did not ask for this, ignore this message.`,
    ).catch((error) => console.error("[mail] reset failed", error));
  }
  return { ok: true };
}

export async function resetPassword(input: unknown): Promise<Result> {
  const parsed = z
    .object({ token: z.string().min(20).max(200), password: z.string().min(8).max(200) })
    .safeParse(input);
  if (!parsed.success) return { error: "Use a password of at least 8 characters." };
  const userId = await redeemAccountToken(parsed.data.token, "reset_password");
  if (!userId) return { error: "This link has expired or was already used. Ask for a new one." };
  await db
    .update(users)
    .set({
      passwordHash: await hashPassword(parsed.data.password),
      // Opening the link proves the mailbox; bumping the version signs out every other device.
      emailVerifiedAt: new Date(),
      sessionVersion: sql`${users.sessionVersion} + 1`,
    })
    .where(eq(users.id, userId));
  return { ok: true };
}

export async function verifyEmail(token: string): Promise<boolean> {
  const userId = await redeemAccountToken(String(token).slice(0, 200), "verify_email");
  if (!userId) return false;
  await db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, userId));
  return true;
}
