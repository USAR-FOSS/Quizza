import { scrypt, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cache } from "react";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { authSecret } from "./auth-secret";

/**
 * Host authentication. Participants are anonymous and never touch this.
 * Sessions are a signed JWT in an httpOnly cookie. Passwords use scrypt from the
 * Node crypto module, so there is no native dependency.
 */

const COOKIE = "quizza_session";
const deriveKey = promisify(scrypt);
const secretKey = () => new TextEncoder().encode(authSecret());

export type SessionUser = typeof users.$inferSelect;

/* ------------------------------ passwords --------------------------- */

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const hash = ((await deriveKey(password, salt, 64)) as Buffer).toString(
    "hex",
  );
  return `scrypt:${salt}:${hash}`;
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const [scheme, salt, hash] = stored.split(":");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = (await deriveKey(password, salt, 64)) as Buffer;
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/* ------------------------------ session ----------------------------- */

export async function createSessionCookie(
  userId: string,
  sessionVersion = 1,
): Promise<void> {
  const token = await new SignJWT({ sub: userId, v: sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secretKey());
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // Safari drops Secure cookies on a plain-http localhost, where there is nothing to protect.
    secure: process.env.NODE_ENV === "production" && !/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(process.env.APP_URL ?? ""),
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

/** Whether this browser signed in within the last ten minutes. Needed to change how one signs in. */
export async function signedInRecently(maxAgeSec = 600): Promise<boolean> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    return typeof payload.iat === "number" && Date.now() / 1000 - payload.iat < maxAgeSec;
  } catch {
    return false;
  }
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export async function revokeUserSessions(userId: string): Promise<void> {
  await db
    .update(users)
    .set({ sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(eq(users.id, userId));
}

export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    const id = typeof payload.sub === "string" ? payload.sub : null;
    if (!id) return null;
    const [u] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!u) return null;
    if (typeof payload.v === "number" && payload.v !== u.sessionVersion) {
      return null;
    }
    return u;
  } catch {
    return null;
  }
});

/** Whether OIDC sign-in is configured on this instance. */
export function oidcEnabled(): boolean {
  return Boolean(process.env.OIDC_CLIENT_ID && process.env.OIDC_CLIENT_SECRET);
}

import { isUserAdmin } from "./admin-auth";
export { isUserAdmin };

/** Requires an authenticated user with administrative role or throws. */
export async function requireAdminUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("401: Sign in required");
  }
  if (!isUserAdmin(user)) {
    throw new Error("403: Admin privileges required");
  }
  return user;
}

/**
 * Validate and sanitize a post-auth redirect path.
 * Must be a relative path on the same origin (starting with a single "/").
 * Rejects control characters, protocol-relative paths ("//"), backslashes,
 * and external URLs.
 */
export function sanitizeRedirectPath(
  next: string | null | undefined,
  fallback = "/dashboard",
): string {
  if (!next || typeof next !== "string") return fallback;
  // Reject ASCII control characters (\x00-\x1F, \x7F), including tab (\t), LF (\n), CR (\r)
  if (/[\x00-\x1F\x7F]/.test(next)) return fallback;
  // Must start with exactly one leading slash (not // or \ or /\)
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  try {
    const parsed = new URL(next, "http://localhost");
    // Ensure it remained same-origin and didn't change protocol/host
    if (parsed.origin !== "http://localhost") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
