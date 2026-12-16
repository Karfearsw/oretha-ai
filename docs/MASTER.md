# Oretha AI — Master Documentation

**One entry point for what Oretha is, what exists today, how it's built,
and how to run it.** Detail lives in the linked docs; this file is the map.
Status labels are honest: **Live** = deployed and verified ·
**Rolling out** = built/deployed, not yet verified end-to-end ·
**Coming soon** = built or scaffolded, not usable yet ·
**Planned** = designed, not built.

Last updated: December 16, 2026.

---

## 1. Vision

Oretha AI is an AI operating system for work and creation — chats, agents,
a virtual office, workflows, connectors, and computer control in one
experience, mobile-first and built to run anywhere: browser, Windows
desktop, or fully local on your own machine (Tinker).

**Roots.** Oretha is named for family. The builder, Benjamin "Benji"
Karfear, is Liberian, Krahn on both sides, born in Ivory Coast where his
family fled during the Liberian civil war. Karfear is his mother's name,
Jelleh his father's, Stackk the one he made for himself. Liberian English
runs through the product's naming — Koloqua (dictation), Melegueta
(grains-of-paradise pepper, the red team).

**Mission, in the owner's words:** *"The AI is going to be the next AGI
for Africa."* That is the ambition this is built toward — an AI built
from African roots, for African builders first, that grows into general
capability: seeing, speaking, connecting, and acting on your behalf.
It is a mission statement, not a claim of achievement. What exists today
is documented surface by surface below, with honest status on each.

**The garden test** is the decision filter for everything shipped:
*does this build the garden or burn it?* Money buys speed; the garden —
the life, the compound, the man — attracts everything else.

**Positioning.** "Your work. Your art. Your AI." Less-refusing for lawful
conversation, with a narrow hard safety floor on illegal categories
(§4). Free to start with no account for the public tools; free tier
pooled across genuinely-free model providers; bring-your-own-key always
rides first and unmetered; fully local when you want nothing to leave
your machine.

---

## 2. What exists today

### Public, no account needed

| Surface | Route | Status | Notes |
|---|---|---|---|
| Launch landing | `/welcome` | **Live** | Web live now, Windows app Coming soon (honest state), free tools, account depth cards |
| Prompt Forge | `/forge` | **Live** | Prompt builder + scorer (Job / Why / Guardrails / Done), image/task/build modes, copy-out |
| Muse Dashboard starter | `/muse-dashboard` | **Live** | Free copy-the-prompt starter; full saved dashboard is signed-in |
| Koloqua dictation | `/koloqua` | **Live, accuracy limited** | Free voice dictation with vocabulary formatting. Browser speech recognizer is weak on iPhone — Whisper upgrade planned (§6). See [koloqua plan](koloqua-windows-mobile-plan.md) |
| Pricing | `/pricing` | **Live** | Free $0 / Pro $12/mo Africa-first ($120/yr, BYOK $8) / Team $25/seat; credits + specialist agents; checkout flag-gated, waitlist CTAs. See [billing](billing.md) |

### Signed-in app

| Surface | Route | Status | Notes |
|---|---|---|---|
| Hub, chats, office, media, guides, workflows | `/hub` `/chats` … | **Live** | Adaptive shell: phone <600px, rail + two-pane 600–839, sidebar 840+, 1200px cap |
| Chat + agents | `/chats`, `/api/chat`, `/api/model/chat` | **Live, needs model key** | Streaming, provider-agnostic, failover chain, memory extraction, mailroom tools. Answers when a paid or free key is configured (§4) |
| Muse Dashboard | `/dashboard` | **Rolling out** | 7-question setup, Today at a Glance, Garden Season 2, Hit & Miss / Profit calendars (bank-verified profit only), Lead Board, six desks, Standing Rules |
| Passkeys | sign-in + Profile → Security | **Rolling out** | Real WebAuthn, passkey-first sign-in, email/password backup, Hub nudge. Device ceremony retest pending |
| Desktop auth handoff | `/auth/handoff` | **Rolling out** | System-browser sign-in → one-time code → `oretha://` deep link. See [handoff contract](desktop-auth-handoff.md) |
| Connectors | Profile → Connectors | **Rolling out** | 38 profiles, brand icons, **Connect something** wizard, full catalog below. See [connectors](connectors.md) |
| Google suite | via Connectors | **Setup needed** | One OAuth grant for Gmail + Calendar + Drive + YouTube, per-service toggles. Needs owner Google Cloud app. See [Google connector](connectors-google.md) |
| Plans + free pool | `/pricing`, Profile | **Live (free) / scaffold (paid)** | Free 3 agents · 1 workflow · 20 msgs/day pooled free models. Stripe + crypto flag-gated off. See [billing](billing.md) |
| Pilot (computer control) | `/pilot` + Windows companion | **Rolling out** | Screenshot-loop control, approval gates, kill switch, Tinker local vision. Rust companion not yet compiled/verified on real Windows. See [Pilot](oretha-pilot.md) |
| Melegueta red team | `/admin/melegueta` | **Live (admin-only)** | Defensive testing of Oretha itself, scope-locked, no target field, 404 for non-admins. See [Melegueta](melegueta.md) |

### Platforms

| Platform | Status | Notes |
|---|---|---|
| Web (aioretha.app) | **Live** | Canonical host www; apex redirects |
| PWA install | **Live** | Manifest + conservative service worker (never caches private data), install card in Hub |
| Microsoft Store (PWA listing) | **Coming soon** | Code ready; Partner Center submission is owner steps. See [Store readiness](microsoft-store-pwa.md) |
| Windows desktop (Tauri) | **Coming soon** | Remote-shell scaffold + Pilot companion code built; nothing downloadable until signed release publishes. See [Windows desktop](windows-desktop.md) |
| Tinker Local (Docker + Ollama) | **Beta** | Self-host, localhost-only, local model, uncensored local model option (user's machine, user's call). See [Tinker](tinker-local.md) |

### Connectors at a glance

38 profiles, each with brand mark, category, what it enables,
plain-language permissions, guided setup, and honest status
(Connected / Available / Setup needed / Coming soon / Needs attention —
nothing shows Connected from catalog data alone).

- **Available with live validation:** GitHub, Linear, Slack, Discord,
  Notion, Airtable, AgentMail, Stripe, HubSpot, Salesforce, Shopify,
  WooCommerce, WordPress, X (read-only), Zoom, Calendly, Telnyx, n8n,
  Zapier, Make, inbound Webhook, generic REST API, Vercel, Neon, Groq,
  OpenAI, Anthropic.
- **Setup needed:** Google, Gmail, Calendar, Drive, YouTube (one grant).
- **Coming soon (provider review):** LinkedIn, Facebook/Meta, Instagram,
  TikTok, QuickBooks, GitHub OAuth.

Setup is wizard-first: goal → connector → permission review → connect
(OAuth / validated API key / webhook) → live test. Credentials are
AES-256-GCM encrypted at rest; user-supplied URLs get SSRF guards.

---

## 3. Architecture

- **App:** Next.js 15.5 (App Router) + React 19 + TypeScript,
  Tailwind CSS v4, liquid-glass design system (blur on chrome only,
  cards tint + border; tokens base `#0A0A0C`, gold `#D4A017`,
  violet `#7C5CFF`).
- **Data:** Prisma 7 + libsql. Production database is **Turso**;
  local/Tinker is SQLite file. Same schema both ways.
- **Auth:** email + password (bcrypt), JWT session cookie
  `oretha_session` (jose, httpOnly), WebAuthn passkeys issuing the
  same session. RP ID `aioretha.app`; apex + www origins allowed.
  Passkeys never run inside a desktop webview — system-browser
  handoff instead.
- **Hosting/deploy path:** production deploys from the **Ocean Luxe
  fork** (`oceanluxe/oretha-ai`) on Vercel, by owner design (Ocean Luxe
  holds the Vercel + database connections). Flow: merge to
  `Karfearsw/oretha-ai` main → sync fork → Vercel deploys → live
  verification. Do not repoint Vercel at Karfearsw.
- **Self-migrating deploys:** `npm run build` runs
  `scripts/migrate-if-configured.mjs` first — Turso URL applies pending
  migrations via the Turso script, `file:` URL runs
  `prisma migrate deploy`, unset skips (local builds). Migration
  failure fails the build loudly; broken code never ships.
- **Desktop:** Tauri v2 remote shell loading aioretha.app (cookie
  session + passkey origin require it), `oretha://` deep-link sign-in,
  Pilot companion commands capability-scoped to the control pill only.

### Model routing

One chain, in order: **BYOK** (user's own key, unmetered) → **paid
primary** (`LLM_PROVIDER`/`LLM_MODEL`/`LLM_API_KEY`, Meta Muse Spark
default, any OpenAI-compatible or Anthropic) → **`LLM_FALLBACKS`** →
**stitched free pool** (Groq → Gemini → OpenRouter, quota-aware,
one key per provider, rotation on rate limit). Billing/auth/rate-limit
failure falls through instead of erroring; with only a free key set,
basic chat works at $0. Tinker replaces the chain with local Ollama.
Details: [free chat models](free-chat-models.md),
[billing](billing.md). `/api/llm-status` reports which provider
actually served last.

### Safety model

- **Hard floor** (`src/lib/safetyFloor.ts`) runs before any provider
  call on user chat/workflows: minors, NCII/undress deepfakes,
  weapons/malware/fraud instructions blocked; self-harm intent answered
  with crisis resources. Narrow legal minimum, not general censorship —
  lawful edgy conversation passes. Internal plumbing opts out.
- **Pilot gates:** deterministic approval before send/submit/pay/
  delete/install/sign-in; credential typing hard-blocked; kill switch
  checked before every input injection; frames transient (60s preview
  cache), action transcript only; never elevated, never approves UAC.
- **Melegueta scope lock:** probes only Oretha's own endpoints,
  host-allowlisted in code, no target field anywhere, evidence
  sanitized, admin-only with 404 for everyone else. No AGPL code
  (ARTEX) shipped closed, ever.
- **Secrets:** env vars / Secure Vault only, never in chat or commits.
  Connector credentials AES-256-GCM at rest; tokens never logged.

### Privacy

Frames from Pilot are processed live, not retained. Tinker keeps data
and model on the user's machine by default (localhost bind, Ollama no
host port, cloud features off). Free-tier Gemini prompts may train
Google models — documented in
[free chat models](free-chat-models.md); don't send private desktops
through free vision routes.

---

## 4. How we build

**BMAD** (Breakthrough Method for Agile AI-Driven Development):
Analysis → Planning → Solutioning → Implementation (SM → Dev → QA
gate) → owner merge tap → fork sync → deploy → live verification.
Owner's loop inside every phase: identify the requirement → understand
the architecture → understand the chosen model → formulate the prompt
→ test → repeat.

Standing rules:

- **One thing at a time**, in master build order. Basic version first;
  expansion only when asked.
- **Merge tap:** nothing merges or deploys without the owner's explicit
  tap. One tap per merge. Branches are pushed so work is visible on
  GitHub before the tap.
- **Five distinct states:** built ≠ pushed ≠ merged ≠ deployed ≠ live.
  Done means verified live in the browser, signed-in where relevant.
  Report which layer was actually checked.
- **Honest copy:** nothing unbuilt claimed live; Coming soon / Rolling
  out badges where true; no fake downloads, stats, or testimonials; no
  competitor name-drops in product copy; plain language in UI.
- **QA gate:** build clean, diff verified on disk, glass system,
  responsive width classes, ≥44px targets, ≥4.5:1 contrast,
  reduced-motion/transparency fallbacks, phone layout unchanged unless
  called out, unverified items listed.
- **Loop-breakers:** QA failure fixed inside the story, max 2 rounds,
  then escalate with evidence. Corrections fix the system (update the
  checklist), not just the sentence.
- **Lane separation:** Oretha and the CRM (Luxe RM) are separate repos,
  forks, deploys, and reports. Never mix pushes or updates between them.

### Pricing (owner-set Dec 16, 2026)

Africa-first anchor: **Pro $12/mo** ($120/yr — 2 months free; BYOK $8/mo;
founder's rate: first 100 lock $12 for life) vs the $20 global tools charge.
Team $25/seat/mo ($250/seat/yr). Free $0 (3 agents, 20 msgs/day, Koloqua
10 min/day, Pilot 5 min/day). Pro: unlimited agents, 1,000 msgs/day, Pilot
120 + Koloqua 120 min/day, all 38 connectors + MCP hub, 2 specialist agents
included. Team adds shared agents/connectors, admin, Melegueta, 300/300
minutes, all 4 specialists. Credits never expire: Starter $5/100, Builder
$15/350, Power $40/1,000; burn Pilot 1/min, Koloqua 1/2min, premium run 2,
agent run 1 (launch rates; bought credits keep their rate). Specialist
agents $9/agent/mo (Sales Coach, Wholesaling Analyst, Content Engine, Office
Manager), Rolling out. Mobile-money payments Coming soon. Single source of
truth: `src/lib/plans.ts`; page, metering, and docs read from it. Checkout
stays flag-gated (`BILLING_ENABLED`) with honest waitlist CTAs until Stripe
prices exist. Full detail: [billing](billing.md).

---

## 5. Roadmap

| Item | Status | What it takes |
|---|---|---|
| Koloqua Whisper upgrade | Planned | MediaRecorder + server-side Whisper large-v3-turbo (Groq), vocabulary-biased decode; replaces weak browser recognizer |
| Pilot Phase 2 streaming | Planned | Continuous frame stream + streaming voice interrupt; needs streaming-capable model route. Phase 1 screenshot loop first, verified on real Windows |
| Windows signed release | Coming soon | Signing (Azure Artifact Signing or Store MSIX), updater keypair, CI build, real-Windows test, publish, then flip landing button |
| Microsoft Store PWA listing | Coming soon | Partner Center account, screenshots, privacy page, submission |
| Billing activation | Scaffolded | Prices set Dec 16, 2026 (Pro $12 Africa-first); create Stripe Products/Prices per [billing](billing.md) env table, test-mode round trip, then `BILLING_ENABLED` |
| Crypto payments | Scaffolded | Processor pick (BTCPay self-hosted vs NOWPayments), KYC, tax/AML record-keeping; compliant by design, no evasion tooling |
| Connector reviews | Coming soon | Provider app registration/review for LinkedIn, Meta, Instagram, TikTok, QuickBooks, GitHub OAuth; Google verification for sensitive scopes |
| Muse Spark connection | Rolling out | Default provider wiring exists (`LLM_PROVIDER=meta`); verify live with owner key — must be really connected, not a UI row |
| Google sign-in (OAuth login) | Planned | Not in app today; passkeys + email/password are the sign-in paths |
| Audit leftovers | Planned | Remaining Nov 27 re-audit items (dead buttons, delete confirmations, public pages) as their own story |

---

## 6. Owner runbook

### Env vars (Vercel, production)

Core: `DATABASE_URL`, `DATABASE_AUTH_TOKEN`, `AUTH_SECRET`.
Chat: `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL`, `LLM_BASE_URL`,
`LLM_FALLBACKS`. Free pool: `LLM_FREE_GROQ_API_KEY`,
`LLM_FREE_GEMINI_API_KEY` (+ OpenRouter via fallbacks).
Google connectors: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
optional `GOOGLE_REDIRECT_URI=https://aioretha.app/api/connectors/google/callback`.
Admin/red team: `ADMIN_EMAILS`, `MELEGUETA_IMPORT_SECRET`.
Alerts: `DISCORD_ALERT_WEBHOOK_URL`.
Pilot vision: `PILOT_VISION_PROVIDER`, `PILOT_VISION_API_KEY`,
`PILOT_VISION_MODEL`, `PILOT_VISION_BASE_URL`.
Billing (off until activation): `BILLING_ENABLED`, `STRIPE_WEBHOOK_SECRET`,
crypto flags — see [billing](billing.md).
Tinker: `ORETHA_TINKER=1`, `OLLAMA_MODEL`, `OLLAMA_VISION_MODEL`.
Full template: `.env.example` (note: it currently lists only core vars;
the rest are documented in the linked docs).

### Keys still needed from owner

1. Free Groq key (console.groq.com/keys) → free pool serves chat at $0.
2. Paid provider billing or BYOK → full-quality chat/workflows.
3. Google Cloud OAuth app → Google/Gmail/Calendar/Drive/YouTube connect.
4. `ADMIN_EMAILS` → Melegueta panel access.
5. Stripe test keys + Pro price → billing activation path.

### Retest checklist (signed in, after each deploy)

1. Dashboard loads with real data.
2. Add passkey (Face ID ceremony on www), sign out, sign in with it.
3. Connectors: wizard end-to-end, all 38 listed, one API-key connect
   validates, disconnect confirms.
4. Chat answers; `/api/llm-status` shows serving provider/tier.
5. Pilot panel loads; pairing after Windows build exists.
6. Phone widths 390 / tablet 768 / desktop 1024–1440, light theme.

### Common failures

- **Chat "temporarily unavailable":** provider key missing/billing
  (402) and no free key set. Set `LLM_FREE_GROQ_API_KEY`.
- **Deploy build fails at `[migrate]`:** usually missing
  `DATABASE_AUTH_TOKEN` in Vercel env. Log says so plainly.
- **Passkey ceremony fails:** must be on aioretha.app/www origin in a
  real browser, never inside a desktop webview.
- **Connector shows Setup needed:** owner env/app registration pending
  (Google especially) — code is built, credentials aren't.
- **Merged but not live:** fork sync or deploy didn't happen. Merged
  ≠ live until both verify.

---

## 7. Document index

- [Free chat models](free-chat-models.md) — $0 chat paths, dated limits
- [Billing](billing.md) — plans, free pool math, Stripe/crypto scaffold
- [Connectors](connectors.md) — catalog, wizard, statuses
- [Google connector](connectors-google.md) — one grant, scopes, setup
- [Oretha Pilot](oretha-pilot.md) — computer control Phase 1 + safety
- [Melegueta](melegueta.md) — internal red team, scope lock
- [Tinker Local](tinker-local.md) — Docker self-host beta
- [Windows desktop](windows-desktop.md) — Tauri shell architecture
- [Desktop auth handoff](desktop-auth-handoff.md) — passkey bridge contract
- [Microsoft Store PWA](microsoft-store-pwa.md) — listing readiness
- [Koloqua plan](koloqua-windows-mobile-plan.md) — dictation surfaces
- `redteam/README.md` — Promptfoo defensive probe suite
- `desktop/README.md` — desktop app build notes
