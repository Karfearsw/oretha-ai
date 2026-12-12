/* ── Shared LLM provider-config primitives ────────────────────────────
 * Extracted from llm.ts so per-user (BYOK) config in userLlm.ts and the
 * env-based chain share one source of truth for provider defaults. */

export interface ProviderConfig {
  provider: string;
  apiKey: string;
  baseUrl: string;
  model: string;
  /** "free" when this entry is the configured free-tier safety net
   * (LLM_FREE_* env) — surfaced honestly in Settings/health. */
  tier?: "free";
}

/* ── Known providers: default base URLs + models ───────────────────── */

export const PROVIDER_DEFAULTS: Record<
  string,
  { baseUrl: string; model: string }
> = {
  meta: { baseUrl: "https://api.meta.ai/v1", model: "muse-spark-1.3" },
  openai: { baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
  anthropic: {
    baseUrl: "https://api.anthropic.com",
    model: "claude-3-5-haiku-latest",
  },
  /* Groq free tier (checked Dec 12, 2026): Llama models left the
   * free/Developer tiers Aug 16, 2026 — free chat is now GPT-OSS
   * 120B/20B and Qwen3.8-27B at 30 req/min, 1,000 req/day,
   * 200k tokens/day (a cut to 10/min + 100/day was announced for
   * Dec 14, 2026 — verify in console.groq.com/settings/limits).
   * llama-3.3-70b-versatile as a default now fails for free keys. */
  groq: {
    baseUrl: "https://api.groq.com/openai/v1",
    model: "openai/gpt-oss-120b",
  },
  /* OpenRouter :free variants: 20 req/min, 50 req/day (1,000/day
   * after buying $10 of credits ever). The openrouter/free router
   * picks a currently-available free model, so it survives the
   * free catalog churn better than pinning one :free id. */
  openrouter: {
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openrouter/free",
  },
  /* Cerebras has NO permanent free tier (checked Dec 12, 2026):
   * one-time $5 trial credit, 30-day expiry, payment method
   * required. Trial models are gpt-oss-120b / qwen-3.8-27b. */
  cerebras: { baseUrl: "https://api.cerebras.ai/v1", model: "gpt-oss-120b" },
  mistral: {
    baseUrl: "https://api.mistral.ai/v1",
    model: "mistral-small-latest",
  },
  /* Gemini via Google's OpenAI-compatible endpoint
   * (ai.google.dev/gemini-api/docs/openai, read Nov 29, 2026).
   * Default model is the one in every current docs sample:
   * gemini-4-hydrogen. gemini-2.5-flash/pro are deprecated and
   * auto-route away on Dec 1, 2026 (Gemini API changelog, Nov 2,
   * 2026), so they must not be the default. No new wire format
   * needed — the OpenAI-compatible builder covers chat completions,
   * streaming, function calling, and GET /models (Bearer auth). */
  gemini: {
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-4-hydrogen",
  },
  /* github-models REMOVED 2026-11-29: GitHub Models was fully retired
   * July 30, 2026 — playground, catalog, inference API, and BYOK are
   * no longer available to any customer (docs.github.com/en/github-models).
   * A stored github-models BYOK key now falls back to the OpenAI
   * defaults in configFor and will fail as invalid_key; re-save the
   * key under a live provider. */
  ollama: { baseUrl: "http://localhost:11434/v1", model: "llama3.3" },
};

export const PROVIDER_NAMES = Object.keys(PROVIDER_DEFAULTS);

/** Build a validated provider config, applying per-provider defaults. */
export function configFor(
  provider: string,
  apiKey: string,
  model?: string | null,
  baseUrl?: string | null,
): ProviderConfig {
  const d = PROVIDER_DEFAULTS[provider] ?? PROVIDER_DEFAULTS.openai;
  return {
    provider,
    apiKey: apiKey.trim(),
    baseUrl: (baseUrl || d.baseUrl).replace(/\/+$/, ""),
    model: model || d.model,
  };
}

/* ── Free-tier safety net (LLM_FREE_* env) ───────────────────────────
 * One genuinely-free provider appended to the END of the failover
 * chain, so basic chat answers even when the paid primary is down
 * on billing (402) — and with ONLY a free key configured, chat
 * works with no paid account at all. Recommended: Groq (fastest,
 * no card) or Gemini AI Studio; OpenRouter :free as a third net.
 * Hugging Face Inference Providers has NO free inference credits
 * (checked Dec 12, 2026) — it is not a free path. Full comparison
 * + owner setup steps: docs/free-chat-models.md.
 *
 *   LLM_FREE_PROVIDER = groq | gemini | openrouter (default groq
 *                       when only a key is set)
 *   LLM_FREE_API_KEY  = the free key (required to enable)
 *   LLM_FREE_MODEL    = optional model override
 *   LLM_FREE_BASE_URL = optional base URL override
 */
export function freeTierConfig(
  env: Record<string, string | undefined>,
): ProviderConfig | null {
  const apiKey = (env.LLM_FREE_API_KEY ?? "").trim();
  if (!apiKey) return null;
  const provider = (env.LLM_FREE_PROVIDER ?? "groq").trim().toLowerCase();
  const cfg = configFor(
    provider,
    apiKey,
    env.LLM_FREE_MODEL,
    env.LLM_FREE_BASE_URL,
  );
  return { ...cfg, tier: "free" };
}
