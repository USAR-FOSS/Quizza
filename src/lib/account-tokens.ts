import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { authTokens } from "@/lib/db/schema";

export type TokenPurpose = "verify_email" | "reset_password";
const TTL_MS: Record<TokenPurpose, number> = { verify_email: 24 * 3_600_000, reset_password: 30 * 60_000 };

/** Only the hash is stored, so a database leak does not hand out working links. */
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function issueAccountToken(userId: string, purpose: TokenPurpose): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.delete(authTokens).where(and(eq(authTokens.userId, userId), eq(authTokens.purpose, purpose)));
  await db.insert(authTokens).values({
    userId,
    purpose,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + TTL_MS[purpose]),
  });
  return token;
}

/** Single use: the conditional update means two requests cannot both redeem it. */
export async function redeemAccountToken(token: string, purpose: TokenPurpose): Promise<string | null> {
  const [row] = await db
    .update(authTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(authTokens.tokenHash, hashToken(token)),
        eq(authTokens.purpose, purpose),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, new Date()),
      ),
    )
    .returning({ userId: authTokens.userId });
  return row?.userId ?? null;
}
