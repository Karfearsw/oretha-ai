/* ── Stitched free-tier provider pool ────────────────────────────────
 * Oretha's Free plan rides one pooled chain across the free providers
 * the owner legitimately holds keys for: Groq → Gemini → OpenRouter.
 * Pooling means routing within each provider's published limits —
 * one key per provider, daily counters in the DB, exhausted providers
 * skipped. It is never quota evasion (no multiple accounts/keys).
 *
 * Env (one key per provider; model/base/cap overrides optional):
 *   LLM_FREE_GROQ_API_KEY / LLM_FREE_GEMINI_API_KEY /
 *   LLM_FREE_OPENROUTER_API_KEY
 *   LLM_FREE_<PROVIDER>_MODEL / _BASE_URL / _DAILY_CAP
 * Legacy single-net vars from feature/free-chat-model are honored as
 * one pool entry: LLM_FREE_PROVIDER / LLM_FREE_API_KEY /
 * LLM_FREE_MODEL / LLM_FREE_BASE_URL. When that branch merges, this
 * module is the canonical parser; its freeTierConfig() can delegate
 * here or be removed.
 *
 * Conservative default caps (checked Dec 12, 2026; see
 * docs/billing.md): Groq 100/day assumes the announced Dec 14 cut
 * (raise LLM_FREE_GROQ_DAILY_CAP if the console still shows 1,000),
 * Gemini 20/day (main Flash free cap), OpenRouter 50/day. Token caps
 * can bind earlier — a 429 marks the provider exhausted for the day.
 */

import { configFor, type ProviderConfig } from "@/lib/llmTypes";

export const FREE_POOL_ORDER = ["groq", "gemini", "openrouter"] as const;
export type FreePoolProvider = (typeof FREE_POOL_ORDER)[number];

export const FREE_POOL_DEFAULT_CAPS: Record<FreePoolProvider, number> = {
  groq: 100,
  gemini: 20,
  openrouter: 50,
};

function envKey(provider: string, suffix: string): string {
  return `LLM_FREE_${provider.toUpperCase()}_${suffix}`;
}

function parseCap(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

/** Ordered, de-duplicated free-pool configs from env. */
export function freePoolConfigs(
  env: Record<string, string | undefined> = process.env,
): ProviderConfig[] {
  const byProvider = new Map<string, ProviderConfig>();

  for (const provider of FREE_POOL_ORDER) {
    const apiKey = (env[envKey(provider, "API_KEY")] ?? "").trim();
    if (!apiKey) continue;
    const cfg = configFor(
      provider,
      apiKey,
      env[envKey(provider, "MODEL")],
      env[envKey(provider, "BASE_URL")],
    );
    byProvider.set(provider, {
      ...cfg,
      tier: "free",
      source: "free-pool",
      dailyRequestCap: parseCap(
        env[envKey(provider, "DAILY_CAP")],
        FREE_POOL_DEFAULT_CAPS[provider],
      ),
    });
  }

  // Legacy single safety net (feature/free-chat-model): fold it into
  // the pool instead of running a second parser/chain.
  const legacyKey = (env.LLM_FREE_API_KEY ?? "").trim();
  if (legacyKey) {
    const provider = (env.LLM_FREE_PROVIDER ?? "groq").trim().toLowerCase();
    if (!byProvider.has(provider)) {
      const cfg = configFor(
        provider,
        legacyKey,
        env.LLM_FREE_MODEL,
        env.LLM_FREE_BASE_URL,
      );
      const known = (FREE_POOL_ORDER as readonly string[]).includes(provider)
        ? FREE_POOL_DEFAULT_CAPS[provider as FreePoolProvider]
        : 50;
      byProvider.set(provider, {
        ...cfg,
        tier: "free",
        source: "free-pool",
        dailyRequestCap: parseCap(env.LLM_FREE_DAILY_CAP, known),
      });
    }
  }

  const ordered: ProviderConfig[] = [];
  for (const provider of FREE_POOL_ORDER) {
    const cfg = byProvider.get(provider);
    if (cfg) ordered.push(cfg);
  }
  for (const [provider, cfg] of byProvider) {
    if (!(FREE_POOL_ORDER as readonly string[]).includes(provider)) {
      ordered.push(cfg);
    }
  }
  return ordered;
}

export interface ProviderUsageSnapshot {
  provider: string;
  model: string;
  requests: number;
  exhausted: boolean;
}

/** Pure routing selection: pool order, exhausted/at-cap skipped. */
export function selectAvailablePool(
  configs: ProviderConfig[],
  usage: ProviderUsageSnapshot[],
): ProviderConfig[] {
  const byKey = new Map(usage.map((u) => [`${u.provider}::${u.model}`, u]));
  return configs.filter((cfg) => {
    const u = byKey.get(`${cfg.provider}::${cfg.model}`);
    if (!u) return true;
    if (u.exhausted) return false;
    return u.requests < (cfg.dailyRequestCap ?? Number.POSITIVE_INFINITY);
  });
}

/** Combined daily request capacity of the configured pool. */
export function freePoolDailyCapacity(
  configs: ProviderConfig[] = freePoolConfigs(),
): number {
  return configs.reduce((sum, c) => sum + (c.dailyRequestCap ?? 0), 0);
}

export class FreeTierBusyError extends Error {
  code = "free_tier_busy" as const;
  constructor() {
    super(
      "The free tier is busy right now — today's pooled free models are used up. Try again later, add your own key in Settings, or upgrade when billing launches.",
    );
    this.name = "FreeTierBusyError";
  }
}
