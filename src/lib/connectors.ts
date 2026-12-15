/* Connectors: catalog profiles live in connectorCatalog.ts. This module
 * owns live credential validation, encrypted storage, health checks, and
 * task-board sync. Google OAuth is in googleConnector.ts. A connector is
 * only marked connected after a real provider check (or, for inbound
 * webhooks, after Oretha generates and stores its endpoint secret). */

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { prisma } from "@/lib/prisma";
import { encryptSecret, decryptSecret } from "@/lib/agentmail";
import {
  CONNECTOR_CATALOG,
  connectorEntry,
  type ConnectorCatalogEntry,
  type ConnectorKind,
} from "@/lib/connectorCatalog";

export { CONNECTOR_CATALOG, connectorEntry };
export type { ConnectorCatalogEntry, ConnectorKind };

const GITHUB_API = (
  process.env.GITHUB_API_BASE ?? "https://api.github.com"
).replace(/\/+$/, "");
const LINEAR_API = (
  process.env.LINEAR_API_BASE ?? "https://api.linear.app/graphql"
).replace(/\/+$/, "");
const DISCORD_API = (
  process.env.DISCORD_API_BASE ?? "https://discord.com/api/v10"
).replace(/\/+$/, "");
const STRIPE_API = (
  process.env.STRIPE_API_BASE ?? "https://api.stripe.com"
).replace(/\/+$/, "");
const VERCEL_API = (
  process.env.VERCEL_API_BASE ?? "https://api.vercel.com"
).replace(/\/+$/, "");
const HUBSPOT_API = (
  process.env.HUBSPOT_API_BASE ?? "https://api.hubapi.com"
).replace(/\/+$/, "");
const TELNYX_API = (
  process.env.TELNYX_API_BASE ?? "https://api.telnyx.com/v2"
).replace(/\/+$/, "");
const NEON_API = (
  process.env.NEON_API_BASE ?? "https://console.neon.tech/api/v2"
).replace(/\/+$/, "");

/* ── Live validators ─────────────────────────────────────────────────── */

export interface ValidateOk {
  ok: true;
  meta: Record<string, unknown>;
}
export interface ValidateFail {
  ok: false;
  error: string;
}

export type ConnectorFields = Record<string, string>;

export function parseConnectorCredential(
  credential: string,
  fields?: ConnectorFields,
): ConnectorFields {
  if (fields && Object.keys(fields).length > 0) return fields;
  try {
    const parsed = JSON.parse(credential) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return Object.fromEntries(
        Object.entries(parsed as Record<string, unknown>).map(([k, v]) => [
          k,
          typeof v === "string" ? v : String(v ?? ""),
        ]),
      );
    }
  } catch {
    // Legacy single-key credentials are plain strings.
  }
  return { apiKey: credential };
}

export async function validateConnector(
  kind: ConnectorKind,
  credential: string,
  fields?: ConnectorFields,
): Promise<ValidateOk | ValidateFail> {
  const values = parseConnectorCredential(credential, fields);
  const apiKey = values.apiKey ?? credential;
  if (kind === "github") return validateGithub(apiKey);
  if (kind === "linear") return validateLinear(apiKey);
  if (kind === "discord") return validateDiscord(apiKey);
  if (kind === "stripe") return validateStripe(apiKey);
  if (kind === "vercel") return validateVercel(apiKey);
  if (kind === "hubspot") return validateHubspot(apiKey);
  if (kind === "n8n")
    return validateN8n(
      values.instanceUrl ? `${values.instanceUrl}|${apiKey}` : credential,
    );
  if (kind === "telnyx") return validateTelnyx(apiKey);
  if (kind === "neon") return validateNeon(apiKey);
  if (kind === "slack") return validateSlack(apiKey);
  if (kind === "notion") return validateNotion(apiKey);
  if (kind === "airtable") return validateAirtable(apiKey);
  if (kind === "shopify") return validateShopify(values);
  if (kind === "woocommerce") return validateWooCommerce(values);
  if (kind === "wordpress") return validateWordPress(values);
  if (kind === "x") return validateX(apiKey);
  if (kind === "zoom") return validateZoom(values);
  if (kind === "calendly") return validateCalendly(apiKey);
  if (kind === "salesforce") return validateSalesforce(values);
  if (kind === "zapier") return validateOutboundWebhook("Zapier", values.webhookUrl, ["hooks.zapier.com"]);
  if (kind === "make") return validateOutboundWebhook("Make", values.webhookUrl, [".make.com", ".integromat.com"]);
  if (kind === "rest-api") return validateRestApi(values);
  if (kind === "groq")
    return validateModelList("Groq", "https://api.groq.com/openai/v1/models", {
      authorization: `Bearer ${apiKey.trim()}`,
    });
  if (kind === "openai")
    return validateModelList("OpenAI", "https://api.openai.com/v1/models", {
      authorization: `Bearer ${apiKey.trim()}`,
    });
  if (kind === "anthropic")
    return validateModelList("Anthropic", "https://api.anthropic.com/v1/models", {
      "x-api-key": apiKey.trim(),
      "anthropic-version": "2023-06-01",
    });
  return { ok: false, error: "This connector does not take a key." };
}

async function validateGithub(pat: string): Promise<ValidateOk | ValidateFail> {
  try {
    const res = await fetch(`${GITHUB_API}/user`, {
      headers: {
        authorization: `Bearer ${pat}`,
        accept: "application/vnd.github+json",
        "user-agent": "OrethaAI",
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (res.status === 401)
      return { ok: false, error: "GitHub rejected that token — check it and try again." };
    if (!res.ok)
      return { ok: false, error: `GitHub error ${res.status} — try again shortly.` };
    const u = (await res.json()) as { login?: string; name?: string };
    if (!u.login) return { ok: false, error: "Unexpected GitHub response." };
    return { ok: true, meta: { login: u.login, name: u.name ?? null } };
  } catch {
    return { ok: false, error: "Couldn't reach GitHub — check your connection." };
  }
}

async function validateLinear(key: string): Promise<ValidateOk | ValidateFail> {
  try {
    const res = await fetch(LINEAR_API, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: key,
      },
      body: JSON.stringify({ query: "{ viewer { id name email } }" }),
      signal: AbortSignal.timeout(12_000),
    });
    if (res.status === 401 || res.status === 403)
      return { ok: false, error: "Linear rejected that key — check it and try again." };
    if (!res.ok)
      return { ok: false, error: `Linear error ${res.status} — try again shortly.` };
    const j = (await res.json()) as {
      data?: { viewer?: { id: string; name?: string; email?: string } };
      errors?: unknown;
    };
    const viewer = j.data?.viewer;
    if (!viewer) return { ok: false, error: "Linear rejected that key." };
    return {
      ok: true,
      meta: { name: viewer.name ?? null, email: viewer.email ?? null },
    };
  } catch {
    return { ok: false, error: "Couldn't reach Linear — check your connection." };
  }
}

/* ── Slice 2 validators ───────────────────────────────────────────────
 * Each one calls the provider's real API with the pasted key and only
 * succeeds on a real authenticated response. Doc sources (verified
 * 2026-11-29):
 * - Discord: GET /users/@me, "Authorization: Bot <token>" —
 *   docs.discord.com/developers/reference
 * - Stripe: GET /v1/account, "Authorization: Bearer <key>" —
 *   docs.stripe.com/api/authentication
 * - Vercel: GET /v2/user, "Authorization: Bearer <token>" —
 *   vercel.com/docs/rest-api
 * - HubSpot: GET /crm/v3/objects/contacts?limit=1, "Authorization:
 *   Bearer <private-app-token>" — developers.hubspot.com/docs/guides/
 *   apps/private-apps/overview (needs crm.objects.contacts.read)
 * - n8n: GET <instance>/api/v1/workflows?limit=1, header
 *   "X-N8N-API-KEY: <key>" — docs.n8n.io/api/authentication
 * - Telnyx: GET /v2/balance, "Authorization: Bearer <key>" —
 *   developers.telnyx.com/docs/development/api-fundamentals/
 *   first-api-request (their recommended first auth check)
 * - Neon: GET /projects, "Authorization: Bearer <key>" —
 *   neon.com/docs (Get started with the Neon API)
 */

async function validateDiscord(
  token: string,
): Promise<ValidateOk | ValidateFail> {
  // Tolerate a pasted "Bot <token>" value — the header adds the prefix.
  const clean = token.replace(/^Bot\s+/i, "").trim();
  try {
    const res = await fetch(`${DISCORD_API}/users/@me`, {
      headers: {
        authorization: `Bot ${clean}`,
        "user-agent": "OrethaAI",
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (res.status === 401)
      return { ok: false, error: "Discord rejected that bot token — check it and try again." };
    if (!res.ok)
      return { ok: false, error: `Discord error ${res.status} — try again shortly.` };
    const u = (await res.json()) as {
      id?: string;
      username?: string;
      global_name?: string | null;
    };
    if (!u.id || !u.username)
      return { ok: false, error: "Unexpected Discord response." };
    return {
      ok: true,
      meta: { username: u.username, name: u.global_name ?? null, id: u.id },
    };
  } catch {
    return { ok: false, error: "Couldn't reach Discord — check your connection." };
  }
}

async function validateStripe(
  key: string,
): Promise<ValidateOk | ValidateFail> {
  try {
    const res = await fetch(`${STRIPE_API}/v1/account`, {
      headers: {
        authorization: `Bearer ${key.trim()}`,
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (res.status === 401)
      return { ok: false, error: "Stripe rejected that key — check it and try again." };
    if (!res.ok)
      return { ok: false, error: `Stripe error ${res.status} — try again shortly.` };
    const a = (await res.json()) as {
      id?: string;
      email?: string | null;
      business_profile?: { name?: string | null };
      livemode?: boolean;
    };
    if (!a.id) return { ok: false, error: "Unexpected Stripe response." };
    return {
      ok: true,
      meta: {
        accountId: a.id,
        name: a.business_profile?.name ?? a.email ?? null,
        livemode: a.livemode ?? null,
      },
    };
  } catch {
    return { ok: false, error: "Couldn't reach Stripe — check your connection." };
  }
}

async function validateVercel(
  token: string,
): Promise<ValidateOk | ValidateFail> {
  try {
    const res = await fetch(`${VERCEL_API}/v2/user`, {
      headers: {
        authorization: `Bearer ${token.trim()}`,
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (res.status === 401 || res.status === 403)
      return { ok: false, error: "Vercel rejected that token — check it and try again." };
    if (!res.ok)
      return { ok: false, error: `Vercel error ${res.status} — try again shortly.` };
    const j = (await res.json()) as {
      user?: { id?: string; username?: string; email?: string; name?: string };
    };
    const u = j.user;
    if (!u?.id) return { ok: false, error: "Unexpected Vercel response." };
    return {
      ok: true,
      meta: { username: u.username ?? null, email: u.email ?? null, name: u.name ?? null },
    };
  } catch {
    return { ok: false, error: "Couldn't reach Vercel — check your connection." };
  }
}

async function validateHubspot(
  token: string,
): Promise<ValidateOk | ValidateFail> {
  try {
    const res = await fetch(`${HUBSPOT_API}/crm/v3/objects/contacts?limit=1`, {
      headers: {
        authorization: `Bearer ${token.trim()}`,
        accept: "application/json",
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (res.status === 401)
      return { ok: false, error: "HubSpot rejected that token — check it and try again." };
    if (res.status === 403)
      return {
        ok: false,
        error:
          "That token is valid, but its private app is missing the crm.objects.contacts.read scope — add the scope and try again.",
      };
    if (!res.ok)
      return { ok: false, error: `HubSpot error ${res.status} — try again shortly.` };
    const j = (await res.json()) as { total?: number };
    return { ok: true, meta: { totalContacts: j.total ?? null } };
  } catch {
    return { ok: false, error: "Couldn't reach HubSpot — check your connection." };
  }
}

async function validateN8n(
  composite: string,
): Promise<ValidateOk | ValidateFail> {
  // n8n has no central API host — the pasted value carries both facts:
  // "<instance-url>|<api-key>", e.g. https://name.app.n8n.cloud|n8n_api_…
  const sep = composite.indexOf("|");
  if (sep <= 0)
    return {
      ok: false,
      error:
        "Paste your instance URL and API key together, like https://your-name.app.n8n.cloud|n8n_api_…",
    };
  let base = composite.slice(0, sep).trim().replace(/\/+$/, "");
  const key = composite.slice(sep + 1).trim();
  base = base.replace(/\/api\/v1$/i, "");
  const safeBase = await safePublicHttpsUrl(base);
  if (!safeBase || safeBase.pathname !== "/" || !key)
    return {
      ok: false,
      error:
        "That doesn't look like an n8n instance URL + key — use https://your-name.app.n8n.cloud|n8n_api_…",
    };
  try {
    const res = await fetch(`${base}/api/v1/workflows?limit=1`, {
      headers: {
        "x-n8n-api-key": key,
        accept: "application/json",
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (res.status === 401)
      return { ok: false, error: "n8n rejected that API key — check it and try again." };
    if (res.status === 403)
      return {
        ok: false,
        error:
          "That key is valid, but it lacks the workflow:read scope — add the scope in Settings → n8n API and try again.",
      };
    if (!res.ok)
      return { ok: false, error: `n8n error ${res.status} — try again shortly.` };
    const j = (await res.json()) as { data?: unknown[] };
    if (!Array.isArray(j.data))
      return { ok: false, error: "Unexpected n8n response." };
    return { ok: true, meta: { instance: base } };
  } catch {
    return {
      ok: false,
      error: "Couldn't reach that n8n instance — check the URL and your connection.",
    };
  }
}

async function validateTelnyx(
  key: string,
): Promise<ValidateOk | ValidateFail> {
  try {
    const res = await fetch(`${TELNYX_API}/balance`, {
      headers: {
        authorization: `Bearer ${key.trim()}`,
        accept: "application/json",
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (res.status === 401)
      return { ok: false, error: "Telnyx rejected that key — check it and try again." };
    if (res.status === 403)
      return {
        ok: false,
        error:
          "That key is valid, but it can't read the account balance — check the key's permissions.",
      };
    if (!res.ok)
      return { ok: false, error: `Telnyx error ${res.status} — try again shortly.` };
    const j = (await res.json()) as {
      data?: { balance?: string; available_credit?: string; currency?: string };
    };
    const d = j.data;
    if (!d) return { ok: false, error: "Unexpected Telnyx response." };
    return {
      ok: true,
      meta: {
        balance: d.balance ?? null,
        availableCredit: d.available_credit ?? null,
        currency: d.currency ?? null,
      },
    };
  } catch {
    return { ok: false, error: "Couldn't reach Telnyx — check your connection." };
  }
}

async function validateNeon(
  key: string,
): Promise<ValidateOk | ValidateFail> {
  try {
    const res = await fetch(`${NEON_API}/projects`, {
      headers: {
        authorization: `Bearer ${key.trim()}`,
        accept: "application/json",
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (res.status === 401)
      return { ok: false, error: "Neon rejected that key — check it and try again." };
    if (!res.ok)
      return { ok: false, error: `Neon error ${res.status} — try again shortly.` };
    const j = (await res.json()) as { projects?: unknown[] };
    if (!Array.isArray(j.projects))
      return { ok: false, error: "Unexpected Neon response." };
    return { ok: true, meta: { projectCount: j.projects.length } };
  } catch {
    return { ok: false, error: "Couldn't reach Neon — check your connection." };
  }
}

/* ── Additional live validators ───────────────────────────────────────
 * Every Available API-key/webhook connector is verified against the
 * provider (or the user's public HTTPS endpoint) before it can be saved
 * as Connected. User-supplied URLs are SSRF-guarded: HTTPS only, no
 * credentials in the URL, no localhost/private/reserved addresses, DNS
 * results checked, and redirects are not followed during validation. */

function isPrivateIp(ip: string): boolean {
  if (ip === "::1" || ip.toLowerCase().startsWith("fe80:") || ip.toLowerCase().startsWith("fc") || ip.toLowerCase().startsWith("fd")) return true;
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a >= 224
  );
}

export async function safePublicHttpsUrl(
  raw: string | undefined,
  allowedHostSuffixes?: string[],
): Promise<URL | null> {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    (isIP(host) !== 0 && isPrivateIp(host))
  ) {
    return null;
  }
  if (
    allowedHostSuffixes &&
    !allowedHostSuffixes.some((suffix) =>
      suffix.startsWith(".") ? host.endsWith(suffix) : host === suffix,
    )
  ) {
    return null;
  }
  if (isIP(host) === 0) {
    try {
      const addresses = await lookup(host, { all: true, verbatim: true });
      if (addresses.length === 0 || addresses.some((a) => isPrivateIp(a.address))) return null;
    } catch {
      return null;
    }
  }
  return url;
}

async function providerJson(
  label: string,
  url: string,
  init: RequestInit = {},
): Promise<
  | { ok: true; json: Record<string, unknown> }
  | { ok: false; error: string }
> {
  try {
    const res = await fetch(url, {
      ...init,
      redirect: "manual",
      signal: AbortSignal.timeout(12_000),
      headers: { accept: "application/json", ...(init.headers ?? {}) },
    });
    if (res.status >= 300 && res.status < 400)
      return { ok: false, error: `${label} redirected the check. Use the final public HTTPS address and try again.` };
    if (res.status === 401 || res.status === 403)
      return { ok: false, error: `${label} rejected that credential — check it and try again.` };
    if (!res.ok)
      return { ok: false, error: `${label} error ${res.status} — try again shortly.` };
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: true, json };
  } catch {
    return { ok: false, error: `Couldn't reach ${label} — check the address and your connection.` };
  }
}

async function validateSlack(token: string): Promise<ValidateOk | ValidateFail> {
  try {
    const res = await fetch("https://slack.com/api/auth.test", {
      method: "POST",
      headers: { authorization: `Bearer ${token.trim()}` },
      signal: AbortSignal.timeout(12_000),
    });
    const j = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      team?: string;
      user?: string;
      team_id?: string;
      error?: string;
    };
    if (!res.ok || !j.ok)
      return { ok: false, error: "Slack rejected that bot token — check it and try again." };
    return { ok: true, meta: { name: j.team ?? j.user ?? null, teamId: j.team_id ?? null } };
  } catch {
    return { ok: false, error: "Couldn't reach Slack — check your connection." };
  }
}

async function validateNotion(token: string): Promise<ValidateOk | ValidateFail> {
  const r = await providerJson("Notion", "https://api.notion.com/v1/users/me", {
    headers: {
      authorization: `Bearer ${token.trim()}`,
      "notion-version": "2022-06-28",
    },
  });
  if (!r.ok) return r;
  const bot = r.json.bot as { workspace_name?: string } | undefined;
  return {
    ok: true,
    meta: {
      name: bot?.workspace_name ?? (r.json.name as string | undefined) ?? null,
      id: (r.json.id as string | undefined) ?? null,
    },
  };
}

async function validateAirtable(token: string): Promise<ValidateOk | ValidateFail> {
  const r = await providerJson("Airtable", "https://api.airtable.com/v0/meta/whoami", {
    headers: { authorization: `Bearer ${token.trim()}` },
  });
  if (!r.ok) return r;
  return {
    ok: true,
    meta: {
      id: (r.json.id as string | undefined) ?? null,
      email: (r.json.email as string | undefined) ?? null,
      name: (r.json.email as string | undefined) ?? null,
    },
  };
}

async function validateShopify(values: ConnectorFields): Promise<ValidateOk | ValidateFail> {
  const domain = (values.shopDomain ?? "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "");
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(domain))
    return { ok: false, error: "Use the permanent shop domain, like your-store.myshopify.com." };
  const version = process.env.SHOPIFY_API_VERSION ?? "2026-07";
  const r = await providerJson(
    "Shopify",
    `https://${domain}/admin/api/${version}/shop.json`,
    { headers: { "x-shopify-access-token": (values.accessToken ?? "").trim() } },
  );
  if (!r.ok) return r;
  const shop = r.json.shop as { name?: string; domain?: string; myshopify_domain?: string } | undefined;
  if (!shop) return { ok: false, error: "Unexpected Shopify response." };
  return { ok: true, meta: { name: shop.name ?? domain, domain: shop.myshopify_domain ?? domain } };
}

async function validateWooCommerce(values: ConnectorFields): Promise<ValidateOk | ValidateFail> {
  const base = await safePublicHttpsUrl(values.siteUrl);
  if (!base) return { ok: false, error: "Use the store's public HTTPS address." };
  const auth = Buffer.from(`${values.consumerKey ?? ""}:${values.consumerSecret ?? ""}`).toString("base64");
  const r = await providerJson(
    "WooCommerce",
    new URL("/wp-json/wc/v3/system_status", base).toString(),
    { headers: { authorization: `Basic ${auth}` } },
  );
  if (!r.ok) return r;
  const environment = r.json.environment as { site_url?: string } | undefined;
  return { ok: true, meta: { name: base.hostname, siteUrl: environment?.site_url ?? base.origin } };
}

async function validateWordPress(values: ConnectorFields): Promise<ValidateOk | ValidateFail> {
  const base = await safePublicHttpsUrl(values.siteUrl);
  if (!base) return { ok: false, error: "Use the site's public HTTPS address." };
  const auth = Buffer.from(
    `${values.username ?? ""}:${(values.appPassword ?? "").replace(/\s+/g, "")}`,
  ).toString("base64");
  const r = await providerJson(
    "WordPress",
    new URL("/wp-json/wp/v2/users/me", base).toString(),
    { headers: { authorization: `Basic ${auth}` } },
  );
  if (!r.ok) return r;
  return {
    ok: true,
    meta: {
      name: (r.json.name as string | undefined) ?? values.username ?? null,
      username: (r.json.slug as string | undefined) ?? values.username ?? null,
      siteUrl: base.origin,
    },
  };
}

async function validateX(token: string): Promise<ValidateOk | ValidateFail> {
  const r = await providerJson("X", "https://api.x.com/2/users/by/username/X", {
    headers: { authorization: `Bearer ${token.trim()}` },
  });
  if (!r.ok) return r;
  const data = r.json.data as { username?: string } | undefined;
  if (!data?.username) return { ok: false, error: "Unexpected X response." };
  return { ok: true, meta: { name: "X API app access", access: "read-only bearer token" } };
}

async function validateZoom(values: ConnectorFields): Promise<ValidateOk | ValidateFail> {
  try {
    const basic = Buffer.from(`${values.clientId ?? ""}:${values.clientSecret ?? ""}`).toString("base64");
    const tokenRes = await fetch(
      `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(values.accountId ?? "")}`,
      {
        method: "POST",
        headers: { authorization: `Basic ${basic}` },
        signal: AbortSignal.timeout(12_000),
      },
    );
    const tokenJson = (await tokenRes.json().catch(() => ({}))) as { access_token?: string };
    if (!tokenRes.ok || !tokenJson.access_token)
      return { ok: false, error: "Zoom rejected those app credentials — check them and try again." };
    const r = await providerJson("Zoom", "https://api.zoom.us/v2/users/me", {
      headers: { authorization: `Bearer ${tokenJson.access_token}` },
    });
    if (!r.ok) return r;
    const name = [r.json.first_name, r.json.last_name].filter(Boolean).join(" ");
    return {
      ok: true,
      meta: {
        name: name || (r.json.email as string | undefined) || null,
        email: (r.json.email as string | undefined) ?? null,
        accountId: values.accountId ?? null,
      },
    };
  } catch {
    return { ok: false, error: "Couldn't reach Zoom — check your connection." };
  }
}

async function validateCalendly(token: string): Promise<ValidateOk | ValidateFail> {
  const r = await providerJson("Calendly", "https://api.calendly.com/users/me", {
    headers: { authorization: `Bearer ${token.trim()}` },
  });
  if (!r.ok) return r;
  const resource = r.json.resource as { name?: string; email?: string; uri?: string } | undefined;
  if (!resource) return { ok: false, error: "Unexpected Calendly response." };
  return { ok: true, meta: { name: resource.name ?? resource.email ?? null, email: resource.email ?? null } };
}

async function validateSalesforce(values: ConnectorFields): Promise<ValidateOk | ValidateFail> {
  const base = await safePublicHttpsUrl(values.instanceUrl, [".salesforce.com", ".force.com"]);
  if (!base) return { ok: false, error: "Use your Salesforce My Domain HTTPS address." };
  const query = encodeURIComponent("SELECT Id, Name FROM Organization LIMIT 1");
  const r = await providerJson(
    "Salesforce",
    new URL(`/services/data/v62.0/query?q=${query}`, base).toString(),
    { headers: { authorization: `Bearer ${(values.accessToken ?? "").trim()}` } },
  );
  if (!r.ok) return r;
  const records = r.json.records as { Name?: string }[] | undefined;
  return { ok: true, meta: { name: records?.[0]?.Name ?? base.hostname, instanceUrl: base.origin } };
}

async function validateOutboundWebhook(
  label: string,
  rawUrl: string | undefined,
  allowedHostSuffixes: string[],
): Promise<ValidateOk | ValidateFail> {
  const url = await safePublicHttpsUrl(rawUrl, allowedHostSuffixes);
  if (!url) return { ok: false, error: `Paste the ${label} webhook URL from your automation.` };
  try {
    const res = await fetch(url, {
      method: "POST",
      redirect: "manual",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        source: "oretha",
        event: "connector.test",
        message: "Oretha connector test — no action needed.",
        sentAt: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok)
      return { ok: false, error: `${label} returned ${res.status} for the test event — check the automation is listening.` };
    return { ok: true, meta: { name: `${label} webhook`, host: url.hostname, lastTestAt: new Date().toISOString() } };
  } catch {
    return { ok: false, error: `Couldn't reach that ${label} webhook — check the URL.` };
  }
}

async function validateRestApi(values: ConnectorFields): Promise<ValidateOk | ValidateFail> {
  const base = await safePublicHttpsUrl(values.baseUrl);
  if (!base) return { ok: false, error: "Use a public HTTPS API base URL. Private-network addresses are blocked." };
  const headerName = (values.headerName ?? "Authorization").trim();
  if (!/^[A-Za-z0-9-]+$/.test(headerName))
    return { ok: false, error: "The key header name can only contain letters, numbers, and hyphens." };
  const healthPath = (values.healthPath ?? "/").trim();
  if (!healthPath.startsWith("/") || healthPath.startsWith("//"))
    return { ok: false, error: "Health-check path must start with one slash, like /me." };
  const key = (values.apiKey ?? "").trim();
  const headerValue = headerName.toLowerCase() === "authorization" && !/^bearer\s+/i.test(key)
    ? `Bearer ${key}`
    : key;
  const url = new URL(healthPath, base.origin);
  // Preserve a path prefix in the base URL (for example /v1 + /me).
  url.pathname = `${base.pathname.replace(/\/+$/, "")}${healthPath}`.replace(/\/{2,}/g, "/");
  const r = await providerJson("That API", url.toString(), {
    headers: { [headerName]: headerValue },
  });
  if (!r.ok) return r;
  return { ok: true, meta: { name: base.hostname, baseUrl: base.toString(), headerName, healthPath } };
}

async function validateModelList(
  label: string,
  url: string,
  headers: Record<string, string>,
): Promise<ValidateOk | ValidateFail> {
  const r = await providerJson(label, url, { headers });
  if (!r.ok) return r;
  const data = r.json.data as unknown[] | undefined;
  if (!Array.isArray(data)) return { ok: false, error: `Unexpected ${label} response.` };
  return { ok: true, meta: { name: `${label} account`, modelCount: data.length } };
}


/* ── Fetchers: remote items → normalized sync candidates ────────────── */

export interface RemoteWorkItem {
  remoteKey: string;
  title: string;
  url: string | null;
  lane: "In Progress" | "Waiting";
  priority: "high" | "med" | "low";
  meta: string;
}

/** Only GitHub + Linear pull work items onto the task board. The Slice 2
 * connectors validate and store a key but have no sync yet. */
const SYNCABLE_KINDS = new Set<ConnectorKind>(["github", "linear"]);

export async function fetchWorkItems(
  kind: ConnectorKind,
  apiKey: string,
): Promise<{ items: RemoteWorkItem[]; error?: string }> {
  if (kind === "github") return fetchGithubItems(apiKey);
  if (kind === "linear") return fetchLinearItems(apiKey);
  return { items: [], error: "Sync not supported for this connector." };
}

interface GhSearchItem {
  id: number;
  title: string;
  html_url: string;
  state: string;
  updated_at: string;
  repository_url?: string;
  pull_request?: { url: string };
}

async function ghSearch(pat: string, q: string): Promise<GhSearchItem[]> {
  const url =
    `${GITHUB_API}/search/issues?q=${encodeURIComponent(q)}&per_page=20&sort=updated`;
  const res = await fetch(url, {
    headers: {
      authorization: `Bearer ${pat}`,
      accept: "application/vnd.github+json",
      "user-agent": "OrethaAI",
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`github ${res.status}`);
  const j = (await res.json()) as { items?: GhSearchItem[] };
  return j.items ?? [];
}

async function fetchGithubItems(
  pat: string,
): Promise<{ items: RemoteWorkItem[]; error?: string }> {
  try {
    const meRes = await fetch(`${GITHUB_API}/user`, {
      headers: {
        authorization: `Bearer ${pat}`,
        accept: "application/vnd.github+json",
        "user-agent": "OrethaAI",
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (!meRes.ok) return { items: [], error: `github auth ${meRes.status}` };
    const me = (await meRes.json()) as { login: string };

    const [assigned, reviewRequested] = await Promise.all([
      ghSearch(pat, `is:open assignee:${me.login} type:issue`),
      ghSearch(pat, `is:open review-requested:${me.login} type:pr`),
    ]);

    const items: RemoteWorkItem[] = [];
    for (const it of assigned) {
      items.push({
        remoteKey: `github:issue:${it.id}`,
        title: it.title,
        url: it.html_url,
        lane: "In Progress",
        priority: "med",
        meta: "Issue · assigned to you",
      });
    }
    for (const it of reviewRequested) {
      items.push({
        remoteKey: `github:pr:${it.id}`,
        title: `Review: ${it.title}`,
        url: it.html_url,
        lane: "Waiting",
        priority: "high",
        meta: "PR · review requested",
      });
    }
    return { items };
  } catch (err) {
    return {
      items: [],
      error: err instanceof Error ? err.message : "github sync failed",
    };
  }
}

interface LinearIssue {
  id: string;
  title: string;
  url: string | null;
  priority: number;
  state?: { name?: string };
}

async function fetchLinearItems(
  key: string,
): Promise<{ items: RemoteWorkItem[]; error?: string }> {
  try {
    const res = await fetch(LINEAR_API, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: key },
      body: JSON.stringify({
        query:
          'query { viewer { assignedIssues(filter: { state: { type: { neq: "completed" } } }, first: 20, orderBy: updatedAt) { nodes { id title url priority state { name } } } } }',
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return { items: [], error: `linear ${res.status}` };
    const j = (await res.json()) as {
      data?: { viewer?: { assignedIssues?: { nodes?: LinearIssue[] } } };
      errors?: unknown;
    };
    const nodes = j.data?.viewer?.assignedIssues?.nodes ?? [];
    const items = nodes.map((n) => ({
      remoteKey: `linear:issue:${n.id}`,
      title: n.title,
      url: n.url,
      lane: "In Progress" as const,
      priority: (n.priority >= 2 ? "high" : n.priority === 0 ? "low" : "med") as
        | "high"
        | "med"
        | "low",
      meta: `Linear · ${n.state?.name ?? "open"}`,
    }));
    return { items };
  } catch (err) {
    return {
      items: [],
      error: err instanceof Error ? err.message : "linear sync failed",
    };
  }
}

/* ── Sync engine: upsert remote items as board rows ─────────────────── */

export async function syncConnector(
  userId: string,
  kind: ConnectorKind,
): Promise<{ ok: boolean; items: number; created: number; error?: string }> {
  const conn = await prisma.connector.findUnique({
    where: { userId_kind: { userId, kind } },
  });
  if (!conn) return { ok: false, items: 0, created: 0, error: "not_connected" };

  // No work-item fetcher for this kind (Slice 2 connectors): say so
  // plainly instead of writing a sync-error row on every scheduler run.
  if (!SYNCABLE_KINDS.has(kind)) {
    return { ok: false, items: 0, created: 0, error: "sync_not_supported" };
  }

  const apiKey = decryptSecret({
    apiKeyCipher: conn.tokenCipher,
    iv: conn.iv,
    authTag: conn.authTag,
  });

  const { items, error } = await fetchWorkItems(kind, apiKey);
  if (error && items.length === 0) {
    await prisma.connector.update({
      where: { id: conn.id },
      data: { lastSyncAt: new Date(), lastSyncInfo: `error: ${error}` },
    });
    return { ok: false, items: 0, created: 0, error };
  }

  let created = 0;
  for (const item of items) {
    const existing = await prisma.task.findUnique({
      where: { userId_remoteKey: { userId, remoteKey: item.remoteKey } },
      select: { id: true },
    });
    if (existing) continue;
    await prisma.task.create({
      data: {
        userId,
        title: item.title.slice(0, 160),
        source: kind === "github" ? "GitHub" : "Linear",
        lane: item.lane,
        priority: item.priority,
        remoteKey: item.remoteKey,
      },
    });
    created++;
  }

  await prisma.connector.update({
    where: { id: conn.id },
    data: {
      lastSyncAt: new Date(),
      lastSyncInfo: `${items.length} item(s), ${created} new`,
    },
  });

  return { ok: true, items: items.length, created };
}

export async function syncAllConnectors(userId: string) {
  const conns = await prisma.connector.findMany({ where: { userId } });
  const results: { kind: string; ok: boolean; created: number; error?: string }[] =
    [];
  for (const c of conns) {
    // Only GitHub/Linear have task-board fetchers. Other connected
    // services are healthy connectors, not sync failures.
    if (!SYNCABLE_KINDS.has(c.kind as ConnectorKind)) continue;
    const r = await syncConnector(userId, c.kind as ConnectorKind).catch(
      (e) => ({
        ok: false,
        items: 0,
        created: 0,
        error: e instanceof Error ? e.message : "sync failed",
      }),
    );
    results.push({ kind: c.kind, ok: r.ok, created: r.created, error: r.error });
  }
  return results;
}

/* ── Storage helpers ────────────────────────────────────────────────── */

export interface SaveConnectorOptions {
  authType?: string;
  status?: string;
  scopes?: string[];
  accountId?: string | null;
  accountLabel?: string | null;
  expiresAt?: Date | null;
}

export async function saveConnectorToken(
  userId: string,
  kind: ConnectorKind,
  credential: string,
  meta: Record<string, unknown>,
  options: SaveConnectorOptions = {},
): Promise<void> {
  const box = encryptSecret(credential);
  const data = {
    authType: options.authType ?? connectorEntry(kind)?.authType ?? "api_key",
    status: options.status ?? "connected",
    tokenCipher: box.apiKeyCipher,
    iv: box.iv,
    authTag: box.authTag,
    meta: JSON.stringify(meta),
    scopes: JSON.stringify(options.scopes ?? []),
    accountId: options.accountId ?? null,
    accountLabel:
      options.accountLabel ??
      (typeof meta.name === "string" ? meta.name : null),
    expiresAt: options.expiresAt ?? null,
    lastHealthAt: new Date(),
    lastHealthInfo: "Verified at connect time",
  };
  await prisma.connector.upsert({
    where: { userId_kind: { userId, kind } },
    create: { userId, kind, ...data },
    update: data,
  });
}

export async function getConnectorCredential(
  userId: string,
  kind: ConnectorKind,
): Promise<{ row: NonNullable<Awaited<ReturnType<typeof prisma.connector.findUnique>>>; credential: string } | null> {
  const row = await prisma.connector.findUnique({
    where: { userId_kind: { userId, kind } },
  });
  if (!row) return null;
  return {
    row,
    credential: decryptSecret({
      apiKeyCipher: row.tokenCipher,
      iv: row.iv,
      authTag: row.authTag,
    }),
  };
}

export async function markConnectorHealth(
  id: string,
  ok: boolean,
  info: string,
): Promise<void> {
  await prisma.connector.update({
    where: { id },
    data: {
      status: ok ? "connected" : "needs_attention",
      lastHealthAt: new Date(),
      lastHealthInfo: info.slice(0, 240),
    },
  });
}

export async function createInboundWebhook(userId: string): Promise<{
  id: string;
  secret: string;
  path: string;
}> {
  const secret = randomBytes(32).toString("base64url");
  await saveConnectorToken(
    userId,
    "webhook",
    secret,
    { name: "Oretha webhook", eventCount: 0, lastEventAt: null, lastEventType: null },
    { authType: "webhook", accountLabel: "Oretha webhook" },
  );
  const row = await prisma.connector.findUniqueOrThrow({
    where: { userId_kind: { userId, kind: "webhook" } },
    select: { id: true },
  });
  return { id: row.id, secret, path: `/api/connectors/webhook/${row.id}` };
}

export async function recordInboundWebhookEvent(
  id: string,
  providedSecret: string,
  eventType: string,
): Promise<boolean> {
  const row = await prisma.connector.findFirst({
    where: { id, kind: "webhook" },
  });
  if (!row) return false;
  const expected = decryptSecret({
    apiKeyCipher: row.tokenCipher,
    iv: row.iv,
    authTag: row.authTag,
  });
  const providedHash = createHash("sha256").update(providedSecret).digest();
  const expectedHash = createHash("sha256").update(expected).digest();
  if (!timingSafeEqual(providedHash, expectedHash)) return false;

  let meta: Record<string, unknown> = {};
  try {
    meta = JSON.parse(row.meta || "{}") as Record<string, unknown>;
  } catch {
    meta = {};
  }
  const eventCount = typeof meta.eventCount === "number" ? meta.eventCount + 1 : 1;
  const now = new Date();
  await prisma.connector.update({
    where: { id: row.id },
    data: {
      status: "connected",
      lastSyncAt: now,
      lastSyncInfo: `Received ${eventType.slice(0, 80)}`,
      lastHealthAt: now,
      lastHealthInfo: "Webhook event received",
      meta: JSON.stringify({
        ...meta,
        name: "Oretha webhook",
        eventCount,
        lastEventAt: now.toISOString(),
        lastEventType: eventType.slice(0, 80),
      }),
    },
  });
  return true;
}

export async function deleteConnector(
  userId: string,
  kind: ConnectorKind,
): Promise<void> {
  await prisma.connector.deleteMany({ where: { userId, kind } });
}
