/* ── Connectors: real integrations with user-stored keys ──────────────
 * GitHub (PAT) and Linear (API key) are fully functional: keys are
 * live-validated at connect time, AES-256-GCM-encrypted at rest, and
 * synced (assigned issues / review-requested PRs) onto the Task Board
 * as idempotent rows (unique per user + remoteKey).
 *
 * Slice 2 adds key-connectable rows for Telnyx, Discord, Stripe,
 * HubSpot, n8n, Vercel, and Neon — each live-validated against the
 * provider's real API at connect time, keys encrypted at rest the
 * same way. These seven have no task-board sync yet (syncConnector
 * reports sync_not_supported for them instead of failing loudly);
 * their value is a verified, stored credential the app can call on.
 *
 * n8n needs two facts (instance URL + API key) but the connect flow
 * takes one pasted value, so its key is a composite:
 *   https://<instance-host>|<api-key>
 * The validator splits it, validates the key against
 * <instance>/api/v1/workflows, and stores only the host in meta.
 *
 * Email is special: "connected" means the user's AgentMail mailbox
 * exists — state derives from the Mailbox table, no token here.
 *
 * Social/drive/Google connectors (drive, tiktok, youtube, instagram,
 * gmail, gcalendar) and GitHub OAuth require a per-app OAuth flow;
 * they are catalog entries with available=false until an Oretha OAuth
 * app exists for them. Never fake a connection.
 */

import { prisma } from "@/lib/prisma";
import { encryptSecret, decryptSecret } from "@/lib/agentmail";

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

export type ConnectorKind =
  | "github"
  | "linear"
  | "email"
  | "drive"
  | "tiktok"
  | "youtube"
  | "instagram"
  | "telnyx"
  | "discord"
  | "stripe"
  | "hubspot"
  | "n8n"
  | "vercel"
  | "neon"
  | "gmail"
  | "gcalendar"
  | "github-oauth";

export interface ConnectorCatalogEntry {
  id: ConnectorKind;
  name: string;
  desc: string;
  /** Can be connected with a user-pasted key today. */
  keyConnectable: boolean;
  /** Requires an Oretha OAuth app (not available yet). */
  oauthOnly: boolean;
  keyHint?: string;
  keyUrl?: string;
}

export const CONNECTOR_CATALOG: ConnectorCatalogEntry[] = [
  {
    id: "github",
    name: "GitHub",
    desc: "Assigned issues + PRs awaiting your review → task board",
    keyConnectable: true,
    oauthOnly: false,
    keyHint: "ghp_… token with repo + reads",
    keyUrl: "https://github.com/settings/tokens/new?scopes=repo,read:user",
  },
  {
    id: "linear",
    name: "Linear",
    desc: "Assigned issues → task board",
    keyConnectable: true,
    oauthOnly: false,
    keyHint: "lin_api_… key",
    keyUrl: "https://linear.app/settings/api",
  },
  {
    id: "telnyx",
    name: "Telnyx",
    desc: "Calls, SMS + numbers (voice & messaging)",
    keyConnectable: true,
    oauthOnly: false,
    keyHint: "Telnyx API key from Mission Control Portal",
    keyUrl:
      "https://developers.telnyx.com/docs/development/api-fundamentals/first-api-request",
  },
  {
    id: "discord",
    name: "Discord",
    desc: "Bot alerts + server updates",
    keyConnectable: true,
    oauthOnly: false,
    keyHint: "Discord bot token (Bot page in the Developer Portal)",
    keyUrl: "https://discord.com/developers/applications",
  },
  {
    id: "stripe",
    name: "Stripe",
    desc: "Payments, invoices + payouts",
    keyConnectable: true,
    oauthOnly: false,
    keyHint: "sk_live_… secret key (or rk_live_… restricted key)",
    keyUrl: "https://dashboard.stripe.com/apikeys",
  },
  {
    id: "hubspot",
    name: "HubSpot",
    desc: "Contacts, companies + deals",
    keyConnectable: true,
    oauthOnly: false,
    keyHint: "pat-na1-… private app token (needs crm.objects.contacts.read)",
    keyUrl:
      "https://developers.hubspot.com/docs/guides/apps/private-apps/overview",
  },
  {
    id: "n8n",
    name: "n8n",
    desc: "Workflow runs + automations",
    keyConnectable: true,
    oauthOnly: false,
    keyHint:
      "https://your-name.app.n8n.cloud|n8n_api_… (instance URL + API key)",
    keyUrl: "https://docs.n8n.io/api/authentication/",
  },
  {
    id: "vercel",
    name: "Vercel",
    desc: "Deployments + projects",
    keyConnectable: true,
    oauthOnly: false,
    keyHint: "Vercel personal access token",
    keyUrl: "https://vercel.com/account/tokens",
  },
  {
    id: "neon",
    name: "Neon",
    desc: "Postgres projects + branches",
    keyConnectable: true,
    oauthOnly: false,
    keyHint: "Neon API key (Account settings → API keys)",
    keyUrl: "https://console.neon.tech",
  },
  {
    id: "email",
    name: "Email",
    desc: "Inbox triage + task intake (agent mailroom)",
    keyConnectable: false,
    oauthOnly: false,
  },
  {
    id: "drive",
    name: "Cloud Drive",
    desc: "Docs, sheets, assets",
    keyConnectable: false,
    oauthOnly: true,
  },
  {
    id: "tiktok",
    name: "TikTok",
    desc: "Posting + drafts",
    keyConnectable: false,
    oauthOnly: true,
  },
  {
    id: "youtube",
    name: "YouTube",
    desc: "Uploads + analytics",
    keyConnectable: false,
    oauthOnly: true,
  },
  {
    id: "instagram",
    name: "Instagram",
    desc: "Posts + stories",
    keyConnectable: false,
    oauthOnly: true,
  },
  {
    id: "gmail",
    name: "Gmail",
    desc: "Gmail inbox + sending (needs Oretha OAuth app)",
    keyConnectable: false,
    oauthOnly: true,
  },
  {
    id: "gcalendar",
    name: "Google Calendar",
    desc: "Calendar events (needs Oretha OAuth app)",
    keyConnectable: false,
    oauthOnly: true,
  },
  {
    id: "github-oauth",
    name: "GitHub (OAuth)",
    desc: "GitHub via OAuth sign-in, no token paste (needs Oretha OAuth app)",
    keyConnectable: false,
    oauthOnly: true,
  },
];

/* ── Live validators ─────────────────────────────────────────────────── */

export interface ValidateOk {
  ok: true;
  meta: Record<string, unknown>;
}
export interface ValidateFail {
  ok: false;
  error: string;
}

export async function validateConnector(
  kind: ConnectorKind,
  apiKey: string,
): Promise<ValidateOk | ValidateFail> {
  if (kind === "github") return validateGithub(apiKey);
  if (kind === "linear") return validateLinear(apiKey);
  if (kind === "discord") return validateDiscord(apiKey);
  if (kind === "stripe") return validateStripe(apiKey);
  if (kind === "vercel") return validateVercel(apiKey);
  if (kind === "hubspot") return validateHubspot(apiKey);
  if (kind === "n8n") return validateN8n(apiKey);
  if (kind === "telnyx") return validateTelnyx(apiKey);
  if (kind === "neon") return validateNeon(apiKey);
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
  if (!/^https?:\/\/[^/]+$/i.test(base) || !key)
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

export async function saveConnectorToken(
  userId: string,
  kind: ConnectorKind,
  apiKey: string,
  meta: Record<string, unknown>,
): Promise<void> {
  const box = encryptSecret(apiKey);
  await prisma.connector.upsert({
    where: { userId_kind: { userId, kind } },
    create: {
      userId,
      kind,
      tokenCipher: box.apiKeyCipher,
      iv: box.iv,
      authTag: box.authTag,
      meta: JSON.stringify(meta),
    },
    update: {
      tokenCipher: box.apiKeyCipher,
      iv: box.iv,
      authTag: box.authTag,
      meta: JSON.stringify(meta),
    },
  });
}

export async function deleteConnector(
  userId: string,
  kind: ConnectorKind,
): Promise<void> {
  await prisma.connector.deleteMany({ where: { userId, kind } });
}
