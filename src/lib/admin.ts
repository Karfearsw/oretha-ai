import { getSessionUser, type SessionUser } from "@/lib/auth";

/* ── Admin gating (Melegueta) ──────────────────────────────────────
 * There is no role system in the app yet, so admin access is a
 * server-side env allowlist: ADMIN_EMAILS="a@example.com,b@…".
 * Checked on every admin page and API route, server-side only —
 * the client is never trusted, and non-admins get a plain 404 so
 * the admin surface is invisible, not just locked. Unset/empty
 * ADMIN_EMAILS means nobody is admin (fail closed). */

export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return adminEmails().includes(email.trim().toLowerCase());
}

/** The signed-in user if they are on the admin allowlist, else null. */
export async function getAdminUser(): Promise<SessionUser | null> {
  const user = await getSessionUser();
  if (!user || !isAdminEmail(user.email)) return null;
  return user;
}
