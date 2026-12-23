import { randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { apiTokens } from "@/lib/db/schema";
import { hashToken } from "@/lib/account-tokens";
import { getCurrentUser } from "@/lib/auth";
import { bearerToken, HttpError } from "@/lib/api/http";
import { isSameUploadOrigin } from "@/lib/upload-format";

export const API_SCOPES = ["quiz:read", "quiz:write"] as const;
export type ApiScope = (typeof API_SCOPES)[number];
export const TOKEN_PREFIX = "qz_";

export const newApiToken = () => `${TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;

/**
 * The acting user for an owner API: a scoped bearer token, or the signed-in browser.
 * Cookie requests that change data must come from our own origin.
 */
export async function requireApiUser(req: NextRequest, scope: ApiScope): Promise<string> {
  const bearer = bearerToken(req);
  if (bearer?.startsWith(TOKEN_PREFIX)) {
    const [row] = await db
      .update(apiTokens)
      .set({ lastUsedAt: new Date() })
      .where(and(eq(apiTokens.tokenHash, hashToken(bearer)), isNull(apiTokens.revokedAt), gt(apiTokens.expiresAt, new Date())))
      .returning({ ownerId: apiTokens.ownerId, scopes: apiTokens.scopes });
    if (!row) throw new HttpError(401, "invalid_token", "API token is invalid, expired or revoked");
    if (!row.scopes.includes(scope)) throw new HttpError(403, "insufficient_scope", `Token lacks the ${scope} scope`);
    return row.ownerId;
  }
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "unauthorized", "Sign in or send an API token");
  if (req.method !== "GET" && !isSameUploadOrigin(req.headers.get("origin"), req.headers.get("host")))
    throw new HttpError(403, "bad_origin", "Cross-origin request refused");
  return user.id;
}
