/* Google connector: ONE OAuth grant for Gmail, Calendar, Drive, YouTube.
 *
 * YouTube is not a separate login. The user picks services, Oretha asks
 * Google only for those scopes, and later service additions use Google's
 * incremental authorization (include_granted_scopes=true). Access and
 * refresh tokens are stored as one AES-256-GCM-encrypted JSON bundle in
 * the Connector row, using the same scheme as API-key connectors.
 */

import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { decryptSecret, encryptSecret } from "@/lib/agentmail";
import {
  GOOGLE_SERVICES,
  type GoogleServiceId,
} from "@/lib/connectorCatalog";
import {
  deleteConnector,
  getConnectorCredential,
  markConnectorHealth,
  saveConnectorToken,
} from "@/lib/connectors";

const IDENTITY_SCOPES = ["openid", "email", "profile"];
const AUTH_URL =
  process.env.GOOGLE_AUTH_URL ?? "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL =
  process.env.GOOGLE_TOKEN_URL ?? "https://oauth2.googleapis.com/token";
const REVOKE_URL =
  process.env.GOOGLE_REVOKE_URL ?? "https://oauth2.googleapis.com/revoke";
const USERINFO_URL =
  process.env.GOOGLE_USERINFO_URL ??
  "https://openidconnect.googleapis.com/v1/userinfo";
const GOOGLE_API = (
  process.env.GOOGLE_API_BASE_URL ?? "https://www.googleapis.com"
).replace(/\/+$/, "");

export interface GoogleTokenBundle {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: string | null;
  scope: string;
  tokenType: string;
}

export function googleConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim(),
  );
}

export function googleRedirectUri(origin: string): string {
  return (
    process.env.GOOGLE_REDIRECT_URI?.trim() ||
    `${origin.replace(/\/+$/, "")}/api/connectors/google/callback`
  );
}

export function parseGoogleServices(raw: string | null): GoogleServiceId[] {
  if (!raw) return [];
  const allowed = new Set(Object.keys(GOOGLE_SERVICES));
  return [...new Set(raw.split(",").map((s) => s.trim()))].filter(
    (s): s is GoogleServiceId => allowed.has(s),
  );
}

export function scopesForGoogleSelection(
  services: GoogleServiceId[],
  optionalScopeIds: string[] = [],
): string[] {
  const scopes = new Set(IDENTITY_SCOPES);
  for (const service of services) {
    for (const scope of GOOGLE_SERVICES[service].scopes) scopes.add(scope);
    for (const optional of GOOGLE_SERVICES[service].optionalScopes ?? []) {
      if (optionalScopeIds.includes(optional.id)) scopes.add(optional.scope);
    }
  }
  return [...scopes];
}

export function googleServicesForScopes(scopes: string[]): GoogleServiceId[] {
  const granted = new Set(scopes);
  return (Object.keys(GOOGLE_SERVICES) as GoogleServiceId[]).filter((service) =>
    GOOGLE_SERVICES[service].scopes.some((scope) => granted.has(scope)),
  );
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export async function createGoogleAuthorization(input: {
  userId: string;
  origin: string;
  services: GoogleServiceId[];
  optionalScopeIds?: string[];
}): Promise<string> {
  if (!googleConfigured()) throw new Error("google_setup_needed");
  if (input.services.length === 0) throw new Error("google_choose_service");

  const state = randomBytes(32).toString("base64url");
  const codeVerifier = randomBytes(48).toString("base64url");
  const codeChallenge = createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");
  const scopes = scopesForGoogleSelection(
    input.services,
    input.optionalScopeIds ?? [],
  );
  const box = encryptSecret(codeVerifier);

  await prisma.connectorOAuthState.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  });
  await prisma.connectorOAuthState.create({
    data: {
      id: sha256(state),
      userId: input.userId,
      provider: "google",
      services: JSON.stringify(input.services),
      requestedScopes: JSON.stringify(scopes),
      codeVerifierCipher: box.apiKeyCipher,
      iv: box.iv,
      authTag: box.authTag,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    },
  });

  const existing = await prisma.connector.findUnique({
    where: { userId_kind: { userId: input.userId, kind: "google" } },
    select: { accountLabel: true, meta: true },
  });
  let loginHint: string | undefined;
  try {
    const meta = JSON.parse(existing?.meta || "{}") as { email?: string };
    loginHint = meta.email;
  } catch {
    loginHint = undefined;
  }

  const url = new URL(AUTH_URL);
  url.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID!.trim());
  url.searchParams.set("redirect_uri", googleRedirectUri(input.origin));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", scopes.join(" "));
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  if (loginHint) url.searchParams.set("login_hint", loginHint);
  return url.toString();
}

interface GoogleTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
  error?: string;
  error_description?: string;
}

async function exchangeGoogleCode(input: {
  code: string;
  codeVerifier: string;
  origin: string;
}): Promise<GoogleTokenResponse> {
  const body = new URLSearchParams({
    code: input.code,
    client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
    client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
    redirect_uri: googleRedirectUri(input.origin),
    grant_type: "authorization_code",
    code_verifier: input.codeVerifier,
  });
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as GoogleTokenResponse;
  if (!res.ok || !json.access_token) {
    throw new Error("google_token_exchange_failed");
  }
  return json;
}

async function googleUserInfo(accessToken: string): Promise<{
  sub?: string;
  email?: string;
  name?: string;
  picture?: string;
}> {
  const res = await fetch(USERINFO_URL, {
    headers: { authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error("google_userinfo_failed");
  return (await res.json()) as {
    sub?: string;
    email?: string;
    name?: string;
    picture?: string;
  };
}

export async function completeGoogleAuthorization(input: {
  userId: string;
  origin: string;
  code: string;
  state: string;
}): Promise<{ services: GoogleServiceId[]; accountLabel: string | null }> {
  if (!googleConfigured()) throw new Error("google_setup_needed");
  const stateId = sha256(input.state);
  const stateRow = await prisma.connectorOAuthState.findUnique({
    where: { id: stateId },
  });
  // Burn the state on first presentation, even if validation then fails.
  if (stateRow) {
    await prisma.connectorOAuthState.delete({ where: { id: stateId } }).catch(() => {});
  }
  if (
    !stateRow ||
    stateRow.provider !== "google" ||
    stateRow.userId !== input.userId ||
    stateRow.expiresAt.getTime() < Date.now()
  ) {
    throw new Error("google_state_invalid");
  }

  const codeVerifier = decryptSecret({
    apiKeyCipher: stateRow.codeVerifierCipher,
    iv: stateRow.iv,
    authTag: stateRow.authTag,
  });
  const token = await exchangeGoogleCode({
    code: input.code,
    codeVerifier,
    origin: input.origin,
  });
  const profile = await googleUserInfo(token.access_token!);

  const existing = await getConnectorCredential(input.userId, "google").catch(
    () => null,
  );
  let existingBundle: GoogleTokenBundle | null = null;
  if (existing) {
    try {
      existingBundle = JSON.parse(existing.credential) as GoogleTokenBundle;
    } catch {
      existingBundle = null;
    }
  }

  const requestedScopes = JSON.parse(stateRow.requestedScopes || "[]") as string[];
  const grantedScopes = token.scope
    ? token.scope.split(/\s+/).filter(Boolean)
    : requestedScopes;
  const expiresAt = token.expires_in
    ? new Date(Date.now() + token.expires_in * 1000)
    : null;
  const bundle: GoogleTokenBundle = {
    accessToken: token.access_token!,
    refreshToken: token.refresh_token ?? existingBundle?.refreshToken ?? null,
    expiresAt: expiresAt?.toISOString() ?? null,
    scope: grantedScopes.join(" "),
    tokenType: token.token_type ?? "Bearer",
  };
  const services = googleServicesForScopes(grantedScopes);
  const accountLabel = profile.email ?? profile.name ?? null;

  await saveConnectorToken(
    input.userId,
    "google",
    JSON.stringify(bundle),
    {
      name: profile.name ?? accountLabel,
      email: profile.email ?? null,
      picture: profile.picture ?? null,
      services,
      grantedScopes,
    },
    {
      authType: "oauth",
      scopes: grantedScopes,
      accountId: profile.sub ?? null,
      accountLabel,
      expiresAt,
    },
  );
  return { services, accountLabel };
}

async function refreshGoogleBundle(
  userId: string,
  bundle: GoogleTokenBundle,
  meta: Record<string, unknown>,
): Promise<GoogleTokenBundle> {
  if (!bundle.refreshToken) throw new Error("google_reconnect_needed");
  if (!googleConfigured()) throw new Error("google_setup_needed");
  const body = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
    client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
    refresh_token: bundle.refreshToken,
    grant_type: "refresh_token",
  });
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as GoogleTokenResponse;
  if (!res.ok || !json.access_token) {
    const row = await prisma.connector.findUnique({
      where: { userId_kind: { userId, kind: "google" } },
      select: { id: true },
    });
    if (row) await markConnectorHealth(row.id, false, "Google access expired — reconnect Google.");
    throw new Error("google_reconnect_needed");
  }
  const grantedScopes = json.scope
    ? json.scope.split(/\s+/).filter(Boolean)
    : bundle.scope.split(/\s+/).filter(Boolean);
  const expiresAt = json.expires_in
    ? new Date(Date.now() + json.expires_in * 1000)
    : null;
  const next: GoogleTokenBundle = {
    accessToken: json.access_token,
    refreshToken: json.refresh_token ?? bundle.refreshToken,
    expiresAt: expiresAt?.toISOString() ?? null,
    scope: grantedScopes.join(" "),
    tokenType: json.token_type ?? bundle.tokenType,
  };
  await saveConnectorToken(
    userId,
    "google",
    JSON.stringify(next),
    {
      ...meta,
      services: googleServicesForScopes(grantedScopes),
      grantedScopes,
    },
    {
      authType: "oauth",
      scopes: grantedScopes,
      accountLabel:
        typeof meta.email === "string"
          ? meta.email
          : typeof meta.name === "string"
            ? meta.name
            : null,
      expiresAt,
    },
  );
  return next;
}

export async function getGoogleAccessToken(userId: string): Promise<{
  accessToken: string;
  scopes: string[];
  services: GoogleServiceId[];
}> {
  const stored = await getConnectorCredential(userId, "google");
  if (!stored) throw new Error("google_not_connected");
  let bundle: GoogleTokenBundle;
  let meta: Record<string, unknown> = {};
  try {
    bundle = JSON.parse(stored.credential) as GoogleTokenBundle;
    meta = JSON.parse(stored.row.meta || "{}") as Record<string, unknown>;
  } catch {
    throw new Error("google_reconnect_needed");
  }
  const expiresSoon =
    !bundle.expiresAt || new Date(bundle.expiresAt).getTime() < Date.now() + 60_000;
  if (expiresSoon) bundle = await refreshGoogleBundle(userId, bundle, meta);
  const scopes = bundle.scope.split(/\s+/).filter(Boolean);
  return {
    accessToken: bundle.accessToken,
    scopes,
    services: googleServicesForScopes(scopes),
  };
}

export async function checkGoogleHealth(userId: string): Promise<{
  ok: boolean;
  services: GoogleServiceId[];
  checks: Record<string, boolean>;
  error?: string;
}> {
  const stored = await getConnectorCredential(userId, "google");
  if (!stored) return { ok: false, services: [], checks: {}, error: "Google is not connected." };
  try {
    const { accessToken, scopes, services } = await getGoogleAccessToken(userId);
    const checks: Record<string, boolean> = {};
    const profile = await googleUserInfo(accessToken);
    checks.google = Boolean(profile.sub || profile.email);

    const serviceChecks: Partial<Record<GoogleServiceId, string>> = {
      gmail: `${GOOGLE_API}/gmail/v1/users/me/profile`,
      gcalendar: `${GOOGLE_API}/calendar/v3/users/me/calendarList?maxResults=1`,
      drive: `${GOOGLE_API}/drive/v3/about?fields=user`,
      youtube: `${GOOGLE_API}/youtube/v3/channels?part=id&mine=true`,
    };
    for (const service of services) {
      const url = serviceChecks[service];
      if (!url) continue;
      const res = await fetch(url, {
        headers: { authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(12_000),
      }).catch(() => null);
      checks[service] = Boolean(res?.ok);
    }
    const ok = Object.values(checks).every(Boolean);
    await markConnectorHealth(
      stored.row.id,
      ok,
      ok
        ? `Google verified: ${services.join(", ") || "identity only"}`
        : "One Google service check failed — reconnect or add the missing permission.",
    );
    void scopes;
    return { ok, services, checks };
  } catch {
    await markConnectorHealth(
      stored.row.id,
      false,
      "Google access expired — reconnect Google.",
    );
    return {
      ok: false,
      services: [],
      checks: {},
      error: "Google access expired — reconnect Google.",
    };
  }
}

export async function disconnectGoogle(userId: string): Promise<{ revoked: boolean }> {
  const stored = await getConnectorCredential(userId, "google").catch(() => null);
  let revoked = false;
  if (stored) {
    try {
      const bundle = JSON.parse(stored.credential) as GoogleTokenBundle;
      const token = bundle.refreshToken ?? bundle.accessToken;
      if (token) {
        const res = await fetch(REVOKE_URL, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ token }),
          signal: AbortSignal.timeout(12_000),
        });
        revoked = res.ok;
      }
    } catch {
      revoked = false;
    }
  }
  await deleteConnector(userId, "google");
  return { revoked };
}
