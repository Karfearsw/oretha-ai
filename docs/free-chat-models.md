# Free chat models — keeping basic chat alive at $0

Checked **December 12, 2026**. Free tiers move fast and several
well-known ones died this year, so every number below is a dated
snapshot with its source. Re-verify in the provider console before
relying on a limit.

## Why this exists

Core chat went down when the paid provider key had no billing
configured (HTTP 402). The fix that needs no card: a genuinely-free
provider wired as the **last link in the failover chain**
(`LLM_FREE_*` env vars). Primary fails on billing/auth/rate-limit →
chat answers on the free tier instead of erroring. With **only** a
free key configured, basic chat works with no paid account at all.
Connectors and tools layer on top of whichever model answers.

## The options, honestly

| Provider | Truly free? | Free limits (Dec 12, 2026) | Chat models on free | Guardrail posture | Commercial use |
| --- | --- | --- | --- | --- | --- |
| **Groq** (recommended) | Yes — no card | 30 req/min, 1,000 req/day, 8k tok/min, 200k tok/day per model; a cut to 10/min + 100/day was announced for Dec 14, 2026 — verify in console | `openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `qwen/qwen3.8-27b`. Llama models left free tiers Aug 16, 2026 | Standard model refusals; less moralizing than frontier chatbots, not uncensored | Free tier usable in products within limits; limits are org-level |
| **Google Gemini (AI Studio)** | Yes — Google account, no card | Main Flash ≈5 req/min, ~20 req/day; Flash-Lite ≈10–15/min, ~500/day; Gemma ≈30/min, 14,400/day. Per-project, resets midnight Pacific; exact numbers only in your AI Studio | Gemini 4 Hydrogen, Gemini 3.8 Flash, Flash-Lite line, Gemma 4 | Heavily guardrailed; **free-tier prompts/outputs may be used to improve Google products and read by human reviewers** outside EEA/UK/Switzerland | Developer/business use per Gemini API Additional Terms; free-tier data-use caveat above |
| **OpenRouter `:free`** | Yes — no card for 50/day | 20 req/min, 50 req/day; 1,000/day after buying $10 credits ever. Failed attempts count | ~11 `:free` models (Nemotron, Gemma 4, others; catalog churns) or the `openrouter/free` router | Varies by model/provider; privacy setting controls training-data routing | Free models "usually not suitable for production" per OpenRouter |
| **Hugging Face Inference Providers** | **No** | Free accounts get **no monthly inference credits** (removed Nov 2026); calls return 402 until credits are bought. PRO $9/mo includes $2 credits | 133 routed models, all pay-as-you-go | Varies | Pay-as-you-go only — not a free path |
| **Cerebras** | **No** (trial) | One-time $5 credit, 30-day expiry, payment method required; 5 req/min, 1M tok/day on trial | `gpt-oss-120b`, `qwen-3.8-27b` | Standard refusals | Trial only; Developer tier is paid and marked not-for-production |

Sources (checked Dec 12, 2026):
Groq limits/models — https://luciqa.com/blog/groq-free-tier-rate-limits/ ·
https://www.revoyant.com/product/groq ·
announced Dec 14 cut — https://efreedirectory.com/groq-cuts-its-free-tier-to-100-requests-a-day-on-14-december/
Gemini — https://aimoneypilot.net/blog/best-free-ai-apis-2026/ ·
https://freellmapi.co/gemini-api-quota-exceeded
OpenRouter — https://luciqa.com/blog/openrouter-free-models-limits-credits/ ·
https://deftrouter.com/blog/openrouter-free-models
Hugging Face — https://klymentiev.com/blog/huggingface-inference-api ·
https://aionx.co/ai-comparisons/huggingface-inference-api/
Cerebras — https://stacksfree.com/blog/cerebras-free-tier-guide-2026/ ·
https://grabaicredits.com/en/deals/cerebras-inference-free-trial

## Recommended setup (owner steps, ~5 minutes)

Groq first (fastest, no card, no training on your data), Gemini as
an optional second net via `LLM_FALLBACKS`.

1. Create a free Groq key: https://console.groq.com/keys
   (sign up, no payment method needed for the free tier).
2. In Vercel → project → Settings → Environment Variables, set:
   - `LLM_FREE_PROVIDER` = `groq`
   - `LLM_FREE_API_KEY` = the key from step 1
   - (optional) `LLM_FREE_MODEL` = `openai/gpt-oss-20b` for speed
     over smarts; default is `openai/gpt-oss-120b`.
3. Redeploy. Verify: `GET /api/llm-status` shows `free: {provider:
   "groq", …}` and Settings → Providers shows a **Free tier** chip.
   Send a chat — `lastServed` in llm-status names who answered.
4. Optional second net (Gemini): key from
   https://aistudio.google.com/apikey, then add to `LLM_FALLBACKS`:
   `gemini::YOUR_KEY` (default model applies). Mind the free-tier
   data-use caveat in the table above.

Failover order: your BYOK key → paid primary (`LLM_*`) →
`LLM_FALLBACKS` in order → free tier. Failover happens only before
the first streamed token; a mid-stream failure still surfaces.

## The safety floor (why hosted chat is not guardrail-free)

Oretha stays uncensored for lawful conversation. What hosted chat
keeps, regardless of provider, is a narrow legal floor in app code
(`src/lib/safetyFloor.ts`): sexual content involving minors,
non-consensual intimate imagery, weapons/malware/fraud instructions,
and self-harm methods (answered with crisis resources). Reasons are
business-survival, not prudishness: payment processors prohibit
mature AI content, app-store AI rules require filtering/reporting,
and liability sits with Oretha, not the model. Free/local models
refuse inconsistently, so the floor cannot live in the model.

**Local Tinker is different:** the model runs on the user's own
machine, so model choice there is the user's — including uncensored
builds like Dolphin. See "Uncensored local models" in
`docs/tinker-local.md`. The app-level floor above still applies.

## What paid upgrade changes later

- Groq Developer tier: 1,000 req/min, 250k tok/min, pay-as-you-go
  (GPT-OSS 120B $0.33/$0.71 per 1M tokens in/out, Dec 2, 2026).
- Fixing the original paid provider's billing restores the primary;
  the free net stays as insurance at $0.
- Free limits are a prototype budget, not a product budget: at
  100–1,000 requests/day shared across all users, basic chat works
  for testing and light use, then rate-limits. Plan paid capacity
  before marketing chat as unlimited.
