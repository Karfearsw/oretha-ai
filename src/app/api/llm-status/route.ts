import { NextResponse } from "next/server";
import { lastServedInfo, llmChainInfo } from "@/lib/llm";
import { getSessionUser } from "@/lib/auth";
import { getUserLlmSettings } from "@/lib/userLlm";
import { probeProviderBilling, type ProbeStatus } from "@/lib/providerHealth";
import { PROVIDER_DEFAULTS } from "@/lib/llmTypes";
import { notifyOperator } from "@/lib/operatorAlert";
import { tinkerStatus } from "@/lib/tinker";

/* One row per known provider for the Settings health display (Slice 3):
 * which key answers for it — the signed-in user's BYOK key first, then
 * a server env key — or "none" when nothing is configured. `probe` is
 * only set when ?probe=1 asked for a live check. */
export interface ProviderHealthRow {
  provider: string;
  model: string | null;
  source: "user" | "server" | "none";
  probe: ProbeStatus | null;
  /** "free" when this row is the LLM_FREE_* safety net. */
  tier: "free" | null;
}

/* GET /api/llm-status — lets the UI adapt when no provider key is set.
 * Reports the active chain for the signed-in user: their own BYOK key
 * (if stored) is primary; server env keys follow as fallback.
 *
 * Epic 0 (R0.4): `?probe=1` also runs a read-only billing probe over
 * the server-side provider keys (GET {baseUrl}/models, no completion
 * cost) and reports alerting state. A probe that finds billing trouble
 * pages the operator. Anthropic has no list endpoint, so it reports
 * probe: "unsupported" instead of spending a completion. The probe
 * also covers the signed-in user's BYOK key when one is stored —
 * reported with source "user", never paged. */
export async function GET(req: Request) {
  const session = await getSessionUser();
  const info = llmChainInfo();
  const userSettings = session
    ? await getUserLlmSettings(session.id)
    : null;

  const usingUserKey = Boolean(userSettings?.hasKey);
  const probe = new URL(req.url).searchParams.get("probe") === "1";
  const billing = probe
    ? await probeProviderBilling(session?.id ?? null)
    : null;

  // Slice 3: one health row per known provider. Server source = the
  // provider has a key in the env chain; user source = the signed-in
  // user's BYOK key (it answers first, so it wins when both exist).
  const chainProviders = new Map<string, string>();
  if (info.primary) chainProviders.set(info.primary.provider, info.primary.model);
  for (const f of info.fallbacks) chainProviders.set(f.provider, f.model);  const userProvider = usingUserKey ? (userSettings?.provider ?? null) : null;
  const probeByKey = new Map<string, ProbeStatus>();
  for (const b of billing ?? []) probeByKey.set(`${b.source}:${b.provider}`, b.status);
  const providers: ProviderHealthRow[] = Object.keys(PROVIDER_DEFAULTS).map((p) => {
    const source: ProviderHealthRow["source"] =
      userProvider === p ? "user" : chainProviders.has(p) ? "server" : "none";
    return {
      provider: p,
      model:
        userProvider === p
          ? (userSettings?.model ?? PROVIDER_DEFAULTS[p].model)
          : (chainProviders.get(p) ?? PROVIDER_DEFAULTS[p].model),
      source,
      probe: probe ? (probeByKey.get(`${source}:${p}`) ?? null) : null,
      tier: info.free?.provider === p && source === "server" ? "free" : null,
    };
  });
  // A stored provider from before its removal (e.g. retired
  // github-models) isn't in PROVIDER_DEFAULTS — surface it anyway so
  // the stale key isn't silently invisible on the settings page.
  if (userProvider && !(userProvider in PROVIDER_DEFAULTS)) {
    providers.push({
      provider: userProvider,
      model: userSettings?.model ?? null,
      source: "user",
      probe: probe ? (probeByKey.get(`user:${userProvider}`) ?? null) : null,
      tier: null,
    });
  }

  return NextResponse.json({
    configured: info.configured || usingUserKey,
    // When the user rides their own key, report their provider/model.
    provider: usingUserKey
      ? (userSettings?.provider ?? "openai")
      : (info.primary?.provider ?? process.env.LLM_PROVIDER ?? "openai"),
    model: usingUserKey
      ? (userSettings?.model ?? null)
      : (info.primary?.model ?? process.env.LLM_MODEL ?? null),
    fallbacks: info.fallbacks,
    // Free-tier safety net (LLM_FREE_*): basic chat keeps answering
    // when the paid primary is down on billing. Rate-limited by the
    // provider — see docs/free-chat-models.md.
    free: info.free,
    // Which provider actually served the last successful call on
    // this instance (diagnostic hint, not a billing record).
    lastServed: lastServedInfo(),
    source: usingUserKey ? "user" : info.configured ? "server" : "none",
    // Tinker Local (self-hosted Docker): lets Settings show the
    // local-mode card. Disabled/false on cloud deployments.
    tinker: tinkerStatus(),
    // Slice 3: every provider with its key source + live probe status.
    providers,
    // Epic 0: billing health + operator alerting state.
    billing,
    alerting: {
      channel: process.env.DISCORD_ALERT_WEBHOOK_URL ? "discord" : "none",
      configured: Boolean(process.env.DISCORD_ALERT_WEBHOOK_URL),
    },
  });
}

/* POST /api/llm-status { testAlert: true } — fire a test operator alert.
 * Signed-in users only; cooldown-guarded in notifyOperator. Lets QA
 * prove the S0.4 alert path end to end once the webhook is configured. */
export async function POST(req: Request) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as {
    testAlert?: boolean;
  } | null;
  if (!body?.testAlert) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await notifyOperator({
    code: "test",
    title: "Test alert from Oretha",
    detail:
      "Operator alert path check requested from /api/llm-status. If you are reading this, billing alerts reach the operator channel.",
  });
  return NextResponse.json({ alert: result });
}
