import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";

/**
 * Passkey (WebAuthn) server helpers.
 *
 * RP identity: production is locked to aioretha.app. Changing the RP ID
 * later would orphan every registered passkey, so it is a deliberate
 * constant with env overrides only for staging/preview domains:
 *   WEBAUTHN_RP_ID="aioretha.app"
 *   WEBAUTHN_ORIGIN="https://aioretha.app,https://www.aioretha.app"
 *     (comma-separated for more)
 * The site canonicalises to www.aioretha.app while the apex also
 * serves, so BOTH origins must verify — the RP ID aioretha.app is
 * valid for the www subdomain, but expectedOrigin must list the exact
 * origin the browser is on or every ceremony fails.
 * In development (no env set) the RP ID/origin derive from the request
 * URL so localhost works. In production the request Host is never
 * trusted — unset env falls back to the canonical domain.
 */

export const PASSKEY_RP_NAME = "Oretha AI";
export const PROD_RP_ID = "aioretha.app";
/** Apex + www: both serve the site, so both must pass origin checks. */
export const PROD_ORIGINS = [
  "https://aioretha.app",
  "https://www.aioretha.app",
];
export const CHALLENGE_TTL_MS = 5 * 60 * 1000;

export type RpConfig = { rpID: string; origins: string[] };

export function getRpConfig(req: Request): RpConfig {
  const envRpId = process.env.WEBAUTHN_RP_ID?.trim();
  const envOrigins = process.env.WEBAUTHN_ORIGIN?.split(",")
    .map((o) => o.trim().replace(/\/$/, ""))
    .filter(Boolean);

  if (envRpId || (envOrigins && envOrigins.length > 0)) {
    return {
      rpID: envRpId || new URL(envOrigins![0]).hostname,
      origins: envOrigins && envOrigins.length > 0 ? envOrigins : [...PROD_ORIGINS],
    };
  }

  if (process.env.NODE_ENV === "production") {
    return { rpID: PROD_RP_ID, origins: [...PROD_ORIGINS] };
  }

  // Local development: derive from the request so localhost:3000 works
  // with no configuration. Never reached in production.
  try {
    const url = new URL(req.url);
    return { rpID: url.hostname, origins: [url.origin] };
  } catch {
    return { rpID: "localhost", origins: ["http://localhost:3000"] };
  }
}

/* ── Challenges ────────────────────────────────────────────────────
 * Single-use, 5-minute, stored hashed in the DB. The row is deleted
 * the moment a ceremony response arrives — before verification — so a
 * captured response can never be replayed, even after a failed verify.
 */

export type ChallengeKind = "registration" | "authentication";

function hashChallenge(challenge: string): string {
  return createHash("sha256").update(challenge).digest("hex");
}

/** Create and store a fresh challenge; returns the raw challenge bytes. */
export async function createChallenge(
  kind: ChallengeKind,
  userId: string | null,
): Promise<Uint8Array<ArrayBuffer>> {
  const bytes = randomBytes(32);
  const challenge = bytes.toString("base64url");
  // Opportunistic cleanup so abandoned ceremonies don't pile up.
  await prisma.passkeyChallenge.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  });
  await prisma.passkeyChallenge.create({
    data: {
      kind,
      challengeHash: hashChallenge(challenge),
      userId,
      expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS),
    },
  });
  // Raw bytes, not the base64url string: SimpleWebAuthn UTF-8-encodes
  // string challenges before encoding, which would change the value
  // the device signs. Bytes pass through untouched, so the challenge
  // in clientDataJSON is exactly the base64url we hashed above.
  return Uint8Array.from(bytes);
}

/**
 * Extract the challenge from a ceremony response and consume it.
 * Returns the challenge string for SimpleWebAuthn's expectedChallenge,
 * or null if it is unknown, expired, already used, or bound to a
 * different user/ceremony.
 */
export async function consumeChallenge(
  kind: ChallengeKind,
  userId: string | null,
  response: unknown,
): Promise<string | null> {
  const challenge = extractChallenge(response);
  if (!challenge) return null;

  const row = await prisma.passkeyChallenge.findUnique({
    where: { challengeHash: hashChallenge(challenge) },
  });
  if (!row) return null;

  // Consume first, judge second: whatever happens next, this challenge
  // can never be presented again.
  const deleted = await prisma.passkeyChallenge.deleteMany({
    where: { id: row.id },
  });
  if (deleted.count === 0) return null; // lost a race — already consumed

  if (row.kind !== kind) return null;
  if (row.userId !== userId) return null;
  if (row.expiresAt.getTime() < Date.now()) return null;
  return challenge;
}

function extractChallenge(response: unknown): string | null {
  try {
    const clientDataJSON = (response as { response?: { clientDataJSON?: unknown } })
      ?.response?.clientDataJSON;
    if (typeof clientDataJSON !== "string" || clientDataJSON.length > 8192) {
      return null;
    }
    const parsed = JSON.parse(
      Buffer.from(clientDataJSON, "base64url").toString("utf8"),
    ) as { challenge?: unknown };
    return typeof parsed.challenge === "string" && parsed.challenge
      ? parsed.challenge
      : null;
  } catch {
    return null;
  }
}

/* ── Credential storage helpers ──────────────────────────────────── */

export function encodePublicKey(publicKey: Uint8Array): string {
  return Buffer.from(publicKey).toString("base64url");
}

export function decodePublicKey(stored: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(Buffer.from(stored, "base64url"));
}

export function parseTransports(stored: string): string[] {
  try {
    const parsed = JSON.parse(stored) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((t): t is string => typeof t === "string")
      : [];
  } catch {
    return [];
  }
}

/** User-facing label: trimmed, length-capped, never empty. */
export function sanitizePasskeyName(name: unknown): string {
  const cleaned = typeof name === "string" ? name.trim().slice(0, 60) : "";
  return cleaned || "This device";
}

/** Shape sent to the client — no credential material, ever. */
export function publicPasskey(row: {
  id: string;
  name: string;
  deviceType: string;
  backedUp: boolean;
  createdAt: Date;
  lastUsedAt: Date | null;
}) {
  return {
    id: row.id,
    name: row.name,
    deviceType: row.deviceType,
    backedUp: row.backedUp,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
  };
}
