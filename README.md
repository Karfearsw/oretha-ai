# Oretha AI

**Start here: [docs/MASTER.md](docs/MASTER.md)** — vision, what exists today, architecture, how we build, roadmap, owner runbook.

Uncensored, Black-powered AI OS for work and creation — mobile-first. Chats, agents, the KEVO virtual office, workflows, and a media lab in one experience.

## Stack

- **Next.js 15** (App Router) + React 19 + TypeScript
- **Tailwind CSS v4** — design tokens in `src/app/globals.css`
- **Prisma 7** + SQLite (`db/oretha.db`) via the libsql adapter — Postgres-ready schema
- **Auth**: email + password (bcrypt), JWT session cookie (jose), httpOnly
- **LLM**: provider-agnostic streaming (Meta Model API / Muse Spark by default, or any OpenAI-compatible API or Anthropic) with automatic multi-provider failover
- **Memory**: background summarization merges durable facts into `MEMORY.md` after each exchange
- **Mailroom**: each agent gets her own AgentMail inbox — inbound email is triaged (task / reply / archive) onto the Task Board; chat tools (`check_mail`, `list_tasks`) follow the OpenAI/Meta function-calling loop
- framer-motion, lucide-react

## Getting started

```bash
npm install
cp .env.example .env.local   # then set AUTH_SECRET
npx prisma migrate dev       # creates db/oretha.db
npm run dev
```

Open http://localhost:3000 → you'll land on `/welcome` to create an account.

## Tinker Local (self-host beta)

Run Oretha + a local Ollama model on your own computer with Docker —
no cloud account required, data stays local by default:

```bash
cp .env.tinker.example .env.tinker
docker compose --env-file .env.tinker --profile init up -d
```

See [docs/tinker-local.md](docs/tinker-local.md) for install, models,
backup, security, and troubleshooting.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Migrate DB (if configured) + production build + typecheck |
| `npm start` | Serve the production build |
| `npx prisma studio` | Browse the database |

## Structure

```
src/
  app/
    (auth)/        welcome · signup · signin
    (mobile)/      hub · chats · office · media · guides · profile
    api/auth/      register · login · logout · me
    boot/          splash screen
  components/      ui · layout · hub · chats · office · auth
  lib/             prisma · auth · types · mock data
  generated/       prisma client (do not edit; gitignored)
```

## Deploying (Vercel + Turso)

1. Create a Turso database ([turso.tech](https://turso.tech)) and copy its URL + auth token.
2. Push to GitHub, import the repo on [Vercel](https://vercel.com).
3. Add env vars in Vercel → Settings → Environment Variables:
   - `DATABASE_URL` = `libsql://your-db.turso.io`
   - `DATABASE_AUTH_TOKEN` = your Turso token
   - `AUTH_SECRET` = a long random string
   - `LLM_API_KEY` = your OpenAI (or compatible) key — see **Wiring Oretha's voice** below
4. Deploy. The build migrates the database itself before building
   (`scripts/migrate-if-configured.mjs`, wired into `npm run build`):
   with a Turso `DATABASE_URL` + `DATABASE_AUTH_TOKEN` it applies any
   pending migrations via `scripts/apply-migrations-turso.mjs` (the
   Prisma 7 CLI does not migrate remote `libsql://` URLs), with a
   `file:` URL it runs `prisma migrate deploy`, and with no
   `DATABASE_URL` it skips so local/CI builds still work. A migration
   failure fails the build loudly instead of shipping code whose
   tables do not exist. Already-applied migrations are skipped, so
   every deploy re-running this is harmless. Manual equivalent, if
   ever needed: `node scripts/apply-migrations-turso.mjs "libsql://..." "your-token"`,
   verify with `node scripts/verify-turso.mjs "libsql://..." "your-token"`.
   `ORETHA_SKIP_BUILD_MIGRATE=1` opts out (the Tinker image build uses
   it; its entrypoint migrates the real data volume at container start).

## Wiring Oretha's voice (LLM)

The chat is a real streaming completion call. Configure it with env vars — no code changes needed for any OpenAI-compatible provider:

| Variable | Purpose |
|---|---|
| `LLM_PROVIDER` | `meta` (default — Meta Model API / Muse Spark), `openai`, or `anthropic` |
| `LLM_API_KEY` | Provider API key — required for chat. For Meta: create one at [dev.meta.ai](https://dev.meta.ai) (format `LLM\|…\|…`) |
| `LLM_MODEL` | e.g. `muse-spark-1.3` (Meta default), `gpt-4o-mini`, `claude-3-5-haiku-latest` |
| `LLM_BASE_URL` | Optional override — Meta defaults to `https://api.meta.ai/v1`; point at Groq, Together, OpenRouter, or local Ollama |

Her system prompt is composed per request from your five agent files (IDENTITY → SOUL → USER → RULES → MEMORY). After each exchange, a background call extracts durable facts and merges them into `MEMORY.md` — she learns you as you talk.

**Secondary providers (failover).** Set `LLM_FALLBACKS` to a `;`-separated list of `provider::apiKey[::model][::baseUrl]` specs. If the primary fails before the first streamed token — rate limit, outage, bad key, 15s connect timeout — the next provider is tried automatically, in order. Recommended chain for the free tiers: Meta Muse Spark primary, Groq secondary, OpenRouter safety net:

```bash
LLM_FALLBACKS="groq::gsk_yourkey::llama-3.3-70b-versatile;openrouter::sk-or-yourkey::meta-llama/llama-3.3-70b-instruct:free"
```

Once a provider starts streaming, the stream is never switched mid-flight — a mid-stream failure surfaces to the user instead of silently splicing two models' outputs.

With no key set, the UI degrades gracefully: the composer shows a setup hint instead of failing silently.

## Notes

- `src/generated/` and `db/` are gitignored — they're rebuilt via `prisma generate` / `prisma migrate dev` (both wired into npm scripts).
- Switching databases: change `DATABASE_URL` — the Prisma schema and libsql adapter already support remote libsql/Postgres-style URLs.
