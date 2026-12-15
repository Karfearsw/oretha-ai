import { createHash, createHmac, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getRpConfig } from "@/lib/passkeys";

/**
 * Desktop sign-in handoff — web/server side.
 *
 * Passkeys can never run inside the desktop app's webview: the
 * bundled origin (tauri://localhost) can never match the
 * aioretha.app RP ID, so the ceremony would always fail. Instead
 * the desktop app opens the system browser to /auth/handoff, the
 * user signs in there (passkey first, password backup), and the
 * browser returns a one-time code to the app through the fixed
 * oretha:// deep link. The app exchanges the code at
 * POST /api/auth/handoff/exchange for the standard session cookie
 * (createSession — the same one password login issues).
 *
 * Codes follow the PasskeyChallenge storage pattern: 256-bit
 * random, only the SHA-256 hash at rest, deleted the moment they
 * are presented (success or failure), 5-minute expiry. Codes are
 * never logged. The deep-link scheme is a fixed constant — there
 * is deliberately no redirect parameter anywhere in this flow, so
 * it cannot be turned into an open redirect.
 *
 * Full contract for the desktop build: docs/desktop-auth-handoff.md
 */

export const HANDOFF_CLIENTS = ["desktop"] as const;
export type HandoffClient = (typeof HANDOFF_CLIENTS)[number];

export const HANDOFF_CODE_TTL_MS = 5 * 60 * 1000;

/** Fixed return address for the desktop app. Never user-supplied. */
export function handoffDeepLink(code: string): string {
  return `oretha://auth/callback?code=${encodeURIComponent(code)}`;
}

export function isHandoffClient(value: unknown): value is HandoffClient {
  return (
    typeof value === "string" &&
    (HANDOFF_CLIENTS as readonly string[]).includes(value)
  );
}

function hashCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

/**
 * Issue a one-time code for an already-authenticated user.
 * Any older unconsumed codes for the same user + client are
 * invalidated first, so only the newest code can ever work.
 * Returns the raw code — the only moment it exists outside the
 * user's hands. Never log it.
 */
export async function issueHandoffCode(
  userId: string,
  client: HandoffClient,
): Promise<{ code: string; expiresAt: Date }> {
  const code = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + HANDOFF_CODE_TTL_MS);
  // Opportunistic cleanup so abandoned codes don't pile up.
  await prisma.authHandoffCode.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  });
  await prisma.$transaction([
    prisma.authHandoffCode.deleteMany({ where: { userId, client } }),
    prisma.authHandoffCode.create({
      data: { codeHash: hashCode(code), userId, client, expiresAt },
    }),
  ]);
  return { code, expiresAt };
}

/**
 * Consume a presented code. The row is deleted before any judging,
 * so a code can never be presented twice — even after a failed
 * exchange. Returns the bound userId, or null for unknown /
 * expired / replayed / wrong-client codes. Callers must answer all
 * of those identically so the endpoint never reveals whether a
 * code existed.
 */
export async function consumeHandoffCode(
  code: unknown,
  client: unknown,
): Promise<string | null> {
  if (typeof code !== "string" || code.length < 32 || code.length > 128) {
    return null;
  }
  const row = await prisma.authHandoffCode.findUnique({
    where: { codeHash: hashCode(code) },
  });
  if (!row) return null;

  const deleted = await prisma.authHandoffCode.deleteMany({
    where: { id: row.id },
  });
  if (deleted.count === 0) return null; // lost a race — already consumed

  if (!isHandoffClient(client) || row.client !== client) return null;
  if (row.expiresAt.getTime() < Date.now()) return null;
  return row.userId;
}

/* ── Exchange rate limiting ────────────────────────────────────────
 * A 256-bit code cannot be brute-forced, but the exchange endpoint
 * is unauthenticated by design, so failed attempts are capped per
 * caller bucket anyway. Buckets are HMACs of the caller IP (raw
 * IPs are never stored), kept in the DB like AlertCooldown because
 * serverless route bundles do not share memory.
 */

const ATTEMPT_WINDOW_MS = 10 * 60 * 1000;
const ATTEMPT_LOCK_MS = 10 * 60 * 1000;
const ATTEMPT_MAX_FAILURES = 10;

function attemptBucket(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || req.headers.get("x-real-ip")?.trim() || "unknown";
  const key = process.env.AUTH_SECRET ?? "dev-secret-do-not-ship";
  return createHmac("sha256", key).update(`handoff:${ip}`).digest("hex");
}

/** True when this caller has failed too many exchanges recently. */
export async function handoffExchangeLocked(req: Request): Promise<boolean> {
  const row = await prisma.authHandoffAttempt.findUnique({
    where: { bucketHash: attemptBucket(req) },
  });
  return !!row?.lockedUntil && row.lockedUntil.getTime() > Date.now();
}

/** Record a failed exchange; locks the bucket past the failure cap. */
export async function recordHandoffFailure(req: Request): Promise<void> {
  const bucketHash = attemptBucket(req);
  const now = new Date();
  const row = await prisma.authHandoffAttempt.findUnique({
    where: { bucketHash },
  });

  if (!row || now.getTime() - row.windowStart.getTime() > ATTEMPT_WINDOW_MS) {
    await prisma.authHandoffAttempt.upsert({
      where: { bucketHash },
      create: { bucketHash, failures: 1, windowStart: now },
      update: { failures: 1, windowStart: now, lockedUntil: null },
    });
    return;
  }

  const failures = row.failures + 1;
  await prisma.authHandoffAttempt.update({
    where: { bucketHash },
    data: {
      failures,
      lockedUntil:
        failures >= ATTEMPT_MAX_FAILURES
          ? new Date(now.getTime() + ATTEMPT_LOCK_MS)
          : row.lockedUntil,
    },
  });
}

/**
 * Origin check for code issuance. Issuing rides the signed-in
 * browser session, so it must obey the same origin rules as
 * sign-in itself: in production only the canonical RP origins may
 * ask for a code. A missing Origin header (non-browser caller) is
 * refused — the only legitimate caller is the handoff page.
 */
export function handoffOriginAllowed(req: Request): boolean {
  const origin = req.headers.get("origin")?.replace(/\/$/, "");
  if (!origin) return false;
  return getRpConfig(req).origins.includes(origin);
}
