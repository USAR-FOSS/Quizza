import type { users } from "@/lib/db/schema";

export type AdminCheckableUser = Partial<typeof users.$inferSelect>;

/**
 * Checks whether a given user possesses platform administrative privileges.
 * A user is recognized as an admin if:
 * 1. Their database user role is explicitly set to "admin", OR
 * 2. They signed in through OIDC and their email is listed in ADMIN_EMAILS.
 *    Password sign-up does not verify email ownership, so it never qualifies.
 */
export function isUserAdmin(user: AdminCheckableUser | null | undefined): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  const adminEmails = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (user.subject && user.email && adminEmails.includes(user.email.toLowerCase())) {
    return true;
  }
  return false;
}
