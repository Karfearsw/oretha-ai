# Oretha billing: stitched free tier + Stripe + crypto scaffold

Status: **scaffold, flag-gated off.** Free-tier pooling works as soon as
free provider keys are set. Stripe and crypto cannot charge anyone until
their flags and credentials are deliberately configured. Nothing here is
live billing yet.

## Plans

Defined once in `src/lib/plans.ts`; enforced server-side in
`src/lib/billing.ts` at chat send (`/api/chat`, `/api/model/chat`) and
workflow create (`/api/workflows`). Agent-cap enforcement helper
(`assertCanCreateAgent`) exists for the agent-create endpoint; today the
crew is catalog/setup-driven with no create endpoint to gate.

Owner pricing set **Dec 16, 2026 — Pro $12/mo Africa-first**
(global tools charge $20; no competitor name-drops in product copy).
`PRO_PRICE_LABEL` / `TEAM_PRICE_LABEL` env overrides still win for
display; Stripe Price IDs come from env (table below).

| | Free | Pro | Team |
|---|---|---|---|
| Price | $0 | **$12/mo, $120/yr** (2 months free) | **$25/seat/mo, $250/seat/yr** |
| BYOK price | — | $8/mo with own key | — |
| Agents | 3 | Unlimited | Unlimited, shared |
| Workflows | 1 | 5 | 25 |
| Messages/day | 20 | 1,000 | 5,000 |
| Pilot minutes/day | 5 (try-it) | 120 | 300 pooled |
| Koloqua minutes/day | 10 | 120 | 300 pooled |
| Connectors | Core | All 38 + MCP hub | All 38 + MCP hub, shared |
| Specialist agents | $9 each | 2 included | All 4 included |
| Models | Pooled free providers | Paid priority, free pool as backup | Paid priority |

**Founder's rate:** first 100 Pro subscribers lock $12/mo for life.
The pricing page shows no live counter until a real count exists —
never fake scarcity numbers.

**Credits** (never expire, stack on any plan): Starter $5 = 100,
Builder $15 = 350, Power $40 = 1,000. Launch burn rates, subject to
tuning: Pilot 1 credit/min, Koloqua 1 credit/2 min, premium model
run 2 credits, specialist agent run 1 credit. If burn rates change,
credits already bought keep the rate they were bought at.

**Specialist agents** ($9/agent/mo, rolling out): Sales Coach,
Wholesaling Analyst, Content Engine, Office Manager. Users are only
charged for an agent once it is live.

**Africa-first payments:** card checkout rolls out first; mobile-money
payment is Coming soon with regional pricing notes alongside it.

### Stripe Price env vars (create in Stripe, set in Vercel)

| Env var | Product |
|---|---|
| `STRIPE_PRO_PRICE_ID` / `STRIPE_PRO_ANNUAL_PRICE_ID` | Pro $12/mo / $120/yr |
| `STRIPE_TEAM_PRICE_ID` / `STRIPE_TEAM_ANNUAL_PRICE_ID` | Team $25/seat/mo / $250/seat/yr |
| `STRIPE_CREDITS_STARTER_PRICE_ID` | Credits Starter $5 |
| `STRIPE_CREDITS_BUILDER_PRICE_ID` | Credits Builder $15 |
| `STRIPE_CREDITS_POWER_PRICE_ID` | Credits Power $40 |
| `STRIPE_AGENT_SALES_COACH_PRICE_ID` | Sales Coach $9/mo |
| `STRIPE_AGENT_WHOLESALING_PRICE_ID` | Wholesaling Analyst $9/mo |
| `STRIPE_AGENT_CONTENT_PRICE_ID` | Content Engine $9/mo |
| `STRIPE_AGENT_OFFICE_PRICE_ID` | Office Manager $9/mo |

Credits/agent checkout wiring lands with billing activation; until
then the page labels them Rolling out and no charge path exists.

Bring-your-own-key rides first on every plan and is **not metered** —
the user pays their own provider. Internal/background calls (memory,
mail triage, scheduler) use the paid chain first and the free pool only
as a safety net, so they don't drain the public pool first.

While `BILLING_ENABLED` is off, the legacy self-serve plan switch
(`PUT /api/plan`) and legacy Pro users keep working (early access). The
moment billing is enabled, that endpoint refuses and paid access comes
only from a verified Stripe webhook or a confirmed crypto invoice.

## Stitched free tier

One pooled chain across the free providers the owner legitimately holds
keys for, in order **Groq → Gemini → OpenRouter** (`src/lib/freePool.ts`).
Pooling means routing *within* each provider's published limits: one key
per provider, per-provider daily counters in the DB
(`ProviderUsageDay`), exhausted providers skipped, rotation on 429.
It is never quota evasion — no multiple accounts or keys per provider.

Routing rules:

- Free plan: BYOK first, then the pool. Once any pool key is configured,
  free chat never spends paid env quota. (With no pool key at all, free
  chat falls back to the legacy env chain so the app doesn't break.)
- Pro/Team: BYOK, then paid env chain, then the pool as safety net.
- Per-user cap: 20 messages/day (UTC), reserved before the model call
  and released if every provider fails before answering.
- Pool exhausted → honest "free tier busy" message. No fake answers.
- `/api/llm-status` reports pool configuration, caps, and last-served
  provider/tier. `/api/billing` reports the user's plan, usage, and
  per-provider pool usage. Keys are never exposed.

### Pool capacity math (quotas checked Dec 12, 2026)

From the free-chat research (`docs/free-chat-models.md` on
`feature/free-chat-model`):

| Provider | Published free quota | Default cap used here |
|---|---|---|
| Groq | 1,000 req/day, cut to 100/day announced for Dec 14, 2026 | **100/day** (conservative) |
| Gemini (main Flash) | ~20 req/day | **20/day** |
| OpenRouter `:free` | 50 req/day (1,000 after $10 credits ever) | **50/day** |
| **Pooled total** | | **~170 requests/day** |

At 20 messages/user/day, that's roughly **8 free users at full cap**
before the shared pool runs dry — the per-user cap is a fairness limit,
not a guarantee the pool can serve everyone at once. Token-per-minute
caps can bind earlier than request caps; a 429 marks that provider
exhausted for the rest of the UTC day.

If the Groq console still shows 1,000/day after Dec 14, raise
`LLM_FREE_GROQ_DAILY_CAP` (e.g. `900` for headroom) and pooled capacity
becomes ~970/day. Verify in the provider console — don't trust this doc
over the console. Gemini Flash-Lite's higher free cap (~500/day) is
only usable if that exact model is configured via
`LLM_FREE_GEMINI_MODEL` and its cap raised to match.

Privacy note: Gemini's free tier may use prompts/outputs to improve
Google products (human review possible outside EEA/UK/Switzerland).
Keep that in mind for what free-tier users are told; Groq/OpenRouter
terms differ per model. Hugging Face free inference is gone (402 since
Nov 2026) and Cerebras has no permanent free tier — neither is in the
pool.

### Free-pool env

```bash
LLM_FREE_GROQ_API_KEY=...        # console.groq.com, no card
LLM_FREE_GEMINI_API_KEY=...      # AI Studio
LLM_FREE_OPENROUTER_API_KEY=...  # openrouter.ai
# Optional: LLM_FREE_<PROVIDER>_MODEL / _BASE_URL / _DAILY_CAP
```

The legacy single-net vars from `feature/free-chat-model`
(`LLM_FREE_PROVIDER` / `LLM_FREE_API_KEY` / `LLM_FREE_MODEL` /
`LLM_FREE_BASE_URL`) are folded into the pool as one entry. Integration
point when that branch merges: this module is the canonical parser —
its `freeTierConfig()` should delegate here or be removed, and its
Settings "Free tier" chip can read `/api/llm-status` `freePool` /
`lastServed` instead. Both branches touch `src/lib/llm.ts` /
`llmTypes.ts`, so expect merge conflicts there.

## Stripe scaffold

Code: `src/lib/stripeBilling.ts` (no SDK; REST + form encoding, HMAC
webhook verification), routes under `/api/billing/*`.

- `BILLING_ENABLED` off (default) → checkout/portal return 503 before
  any Stripe call. No charge is possible.
- Live keys are refused unless `BILLING_ALLOW_LIVE=1` is also set.
- Checkout: subscription mode, `client_reference_id` + metadata carry
  the user/plan. Entitlement is granted by the **webhook**, never the
  success redirect.
- Webhook: signature-verified (5-minute tolerance), idempotent via
  `BillingEvent`. Handles `checkout.session.completed`,
  `customer.subscription.created/updated/deleted`, `invoice.paid`,
  `invoice.payment_failed` (past_due keeps access during retries).
- Customer Portal for card/cancel/invoices.

### Stripe activation steps (owner)

1. Pro price decided Dec 16, 2026 ($12/mo, $120/yr). Create Products +
   Prices in Stripe **test mode** per the env-var table above; set the
   `STRIPE_*_PRICE_ID` vars in Vercel.
2. Set `STRIPE_SECRET_KEY` (test key) in Vercel env — never in chat or
   git. Set `NEXT_PUBLIC_APP_URL=https://aioretha.app`.
3. Add webhook endpoint `https://aioretha.app/api/billing/stripe/webhook`
   in Stripe (test mode), subscribe to the events above, set
   `STRIPE_WEBHOOK_SECRET`.
4. Run the DB migration (below), set `BILLING_ENABLED=1` in a preview
   deployment, and run a test-mode checkout with Stripe's test card.
   Verify: entitlement flips to Pro from the webhook, portal opens,
   cancel downgrades at period end, `PUT /api/plan` now refuses.
5. Only then repeat with live keys + `BILLING_ALLOW_LIVE=1` in
   production. Decide what happens to legacy early-access Pro users
   before this flip — they lose Pro unless granted a subscription.

## Crypto scaffold

Code: `src/lib/cryptoBilling.ts`, routes `/api/billing/crypto/*`.
`CRYPTO_PAYMENTS_ENABLED` off (default) → no invoice can be created.
Only a `mock` processor is implemented (test invoices, blocked in
production unless `CRYPTO_ALLOW_MOCK=1`); naming a real processor
throws "not wired yet" until its adapter and credentials land, so a
flag flip alone can never half-open real payments.

Flow: invoice row (`CryptoInvoice`) → processor checkout URL →
HMAC-verified webhook confirmation → accounting fields recorded
(tx hash, crypto amount/currency, **USD value at receipt**, processor
invoice ID, paid time) → entitlement activated for
`CRYPTO_PLAN_PERIOD_DAYS` (default 30). Crypto is prepaid time, not an
auto-renewing subscription — say so in the UI when it launches.

### Processor options (checked Dec 12, 2026 — re-verify before choosing)

| Option | Fees (cited) | Notes |
|---|---|---|
| **BTCPay Server** (self-hosted) | 0% processing; hosting ~$10–70/mo + network fees | Open-source, Bitcoin/Lightning-first, funds to your wallet, you operate it. Best control/compliance posture if ops are acceptable. |
| **NOWPayments** (hosted) | ~1.0% mono-currency, ~1.5% auto-convert; conversions ~0.5%; no setup/monthly in cited material | Broad coin + stablecoin support, hosted checkout, KYC on the business side. Easiest multi-asset path. |
| Coinbase Commerce | ~1% cited | Research found a reported Mar 31, 2026 shutdown/migration to Coinbase Business for US/Singapore — do not choose without re-verifying current status directly with Coinbase. |

Recommendation: **BTCPay** if Bitcoin/stablecoin-via-Lightning scope is
enough and self-hosting is acceptable; **NOWPayments** if broad
coin/stablecoin acceptance with hosted checkout matters more. Final
choice is the owner's. This connects to the Karfear Labs
crypto/stablecoin idea — same processor decision can serve both.

### Compliance, plainly

Crypto acceptance is built compliant-by-design. There is no tooling or
design here to evade sanctions, AML, KYC, or tax law, and there never
will be. Before activation the owner must handle, with professional
advice where needed:

- **Tax**: crypto received for services is income at USD fair market
  value on receipt; later sale/conversion can create capital gains.
  The invoice record keeps USD value at receipt for exactly this.
- **Records**: keep invoice, tx hash, amount, USD value, and customer
  linkage for the applicable retention period; reconcile against the
  processor/wallet regularly.
- **AML/KYC/sanctions**: use a processor that screens, or screen
  yourself if self-hosting; do not accept funds from sanctioned
  parties/jurisdictions. Processor terms and local law govern.
- **Refunds/volatility**: decide and publish a refund policy (crypto
  payments are hard to reverse; refunds are new transactions, usually
  at USD value). Convert promptly or accept price risk knowingly.
- **Consumer law**: prepaid period, expiry, and renewal behavior must
  be stated before payment.

### Crypto activation steps (owner)

1. Pick processor (above); complete its business verification/KYC.
2. Implement/verify its adapter in `cryptoBilling.ts` (invoice create
   + webhook payload translation to `CryptoConfirmation`).
3. Set `CRYPTO_PROCESSOR`, `CRYPTO_PRO_PRICE_USD_CENTS`,
   `CRYPTO_WEBHOOK_SECRET`, processor credentials via env.
4. Test with a small real invoice in a preview deployment; verify
   entitlement activation + accounting fields.
5. Set `CRYPTO_PAYMENTS_ENABLED=1`. Confirm tax/accounting handling
   with your accountant before meaningful volume.

## Database

Migration `20261212193000_free_tier_billing` adds `BillingSubscription`,
`UsageDay`, `ProviderUsageDay`, `BillingEvent`, `CryptoInvoice`.
Generated from `prisma migrate diff` against origin/main schema; **not
run on production**. Deploy order: merge → sync `oceanluxe/oretha-ai`
fork → `prisma migrate deploy` against the production DB → verify live.
Metering fails open (logged) if tables are missing so chat doesn't go
down pre-migration, but billing must not be called live until the
migration has run.

## Env summary

See `.env.example` sections: stitched free tier, billing scaffold,
crypto scaffold. Flags: `BILLING_ENABLED`, `CRYPTO_PAYMENTS_ENABLED`
(both off by default).

## Smoke tests

`scripts/billing-check.mts` covers pool ordering/exhausted skip,
per-user cap, provider claim caps, webhook signature rejection,
flags-off checkout impossibility, and mock crypto activation against a
throwaway DB. Real Stripe test-mode round trip needs owner test keys;
real crypto invoice needs a processor account — both unverified here.
