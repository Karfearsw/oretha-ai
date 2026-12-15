# Tinker Local (beta)

Tinker Local runs Oretha on your own computer with Docker. The app,
the database, and the AI model all stay on that computer by default.
No cloud account is required.

This is a **beta self-host package**, not the Windows desktop app and
not a hosted service. You install Docker, download a local model
once, and open Oretha in your browser at `http://localhost:3000`.

## What stays local — and what can leave

With the default settings:

- Accounts, chats, agent files, tasks, and workflows live in a local
  SQLite database in the `oretha-data` Docker volume.
- Chat answers come from the Ollama container on the same computer.
  Ollama cloud features are disabled (`OLLAMA_NO_CLOUD=1`).
- Oretha binds to `127.0.0.1` only. Other computers on your network
  cannot open it, and Ollama publishes no host port at all.
- The workflow sweeper still runs locally every few minutes. With no
  mail or connectors connected, it has nothing external to call.

Data can leave the computer only if **you** turn on an outside
service, for example:

- saving your own cloud API key in Settings (it answers first);
- setting `LLM_FALLBACKS` to cloud providers;
- connecting AgentMail or a connector (GitHub, Linear, Stripe, …);
- setting a Discord alert webhook;
- pointing `DATABASE_URL` at a remote database (Tinker refuses this
  unless you explicitly set `ORETHA_TINKER_ALLOW_REMOTE_DB=1`).

The first install needs internet to download Docker images and the
model. After that, normal local use does not need a cloud account.
Browser speech recognition, if you use it, is provided by your
browser and may use that browser vendor's service.

## Before you start

You need:

- Docker with Compose v2:
  - Windows or Mac: Docker Desktop.
  - Linux: Docker Engine + the Compose plugin.
- About **12 GB of free disk** for the first install (app image,
  Ollama image, and the default model), more if you add models.
- **8 GB RAM minimum, 16 GB recommended** for the default model.
  A GPU is optional and makes replies much faster. Docker on macOS
  cannot use the Mac GPU, so Tinker runs on CPU there.
- This repository checked out on the computer.

Default model: **`qwen3:4b`** — a current small tool-capable model in
the Ollama library, about 2.5 GB to download, chosen to run on
modest hardware. Model choices and sizes change over time; check the
[Ollama library](https://ollama.com/library) before picking a bigger
one.

| Model | Approx. download | Good for |
| --- | ---: | --- |
| `llama3.2:3b` | ~2.0 GB | Smallest sensible start, older laptops |
| `qwen3:4b` (default) | ~2.5 GB | Balanced quality, tools, modest hardware |
| `qwen3:8b` | ~5.2 GB | Better answers; 16 GB RAM or 8 GB VRAM helps |
| `llama3.1:8b` | ~4.9 GB | Familiar 8B alternative |

Larger models need more RAM/VRAM and disk, and long chats need extra
memory beyond the download size. If replies are painfully slow or
the model will not load, step down a size.

## Install

Run these from the repository root. The commands are the same on
Windows (PowerShell or WSL), macOS, and Linux; only the copy command
differs.

### 1. Create your settings file

Windows PowerShell:

```powershell
Copy-Item .env.tinker.example .env.tinker
```

macOS / Linux:

```bash
cp .env.tinker.example .env.tinker
```

You can start with no edits. `AUTH_SECRET` may stay blank: Tinker
generates a strong secret on first start and keeps it in the data
volume. If you set your own, use 32+ random characters.

### 2. Start Tinker and download the model (first run)

```bash
docker compose --env-file .env.tinker --profile init up -d
```

This builds the Oretha image, starts Ollama, downloads the model
into the `ollama-models` volume, applies database migrations, and
starts Oretha. The first run can take a while.

Watch progress if you like:

```bash
docker compose --env-file .env.tinker logs -f
```

### 3. Open Oretha

Open <http://localhost:3000> and create your local account. There is
no cloud sign-up; the account exists only in your local database.

Check the local model any time in **Settings → Tinker Local beta →
Check local model**.

### Later starts

```bash
docker compose --env-file .env.tinker up -d
```

Stop (data and models are kept):

```bash
docker compose --env-file .env.tinker down
```

> Always include `--env-file .env.tinker`. Compose reads that file
> for port/model interpolation, and the Oretha service loads it as
> its runtime environment (Ollama only receives its keep-alive
> setting, never your secrets). Plain `docker compose up` uses
> defaults and can disagree with edits you made in `.env.tinker`.

## Change the model

1. Edit `OLLAMA_MODEL` in `.env.tinker` (for example `qwen3:8b`).
2. Download it:

   ```bash
   docker compose --env-file .env.tinker --profile init up model-init
   ```

3. Restart Oretha:

   ```bash
   docker compose --env-file .env.tinker up -d
   ```

Old models stay in the volume until you remove them with Ollama's
own commands. They use disk, so delete sizes you no longer use.

## Uncensored local models (your machine, your choice)

Tinker runs on your computer, so which model answers is your call —
including uncensored builds that hosted providers won't serve. The
Dolphin family (Eric Hartford) is the long-standing option in
Ollama's library. Checked December 12, 2026:

| Model | Download | Context | Notes |
| --- | ---: | ---: | --- |
| `dolphin3:8b` | ~4.9 GB | 128K | Dolphin 3.0 on Llama 3.1 8B; the current pick. 8 GB GPU or 16 GB RAM Mac handles it |
| `dolphin-mistral` | ~4.1 GB | 32K | Dolphin 2.8 on Mistral 7B; lightest of the family |
| `dolphin-llama3:8b` | ~4.7 GB | 8K | Previous generation; short context |
| `dolphin-mixtral:8x7b` | ~26 GB | 32K | Needs ~28 GB memory — big rigs only |

To use one: set `OLLAMA_MODEL=dolphin3:8b` in `.env.tinker`, then
follow "Change the model" above. The default stays `qwen3:4b`.

Honest notes: uncensored means the refusal training was filtered
out — quality and judgment vary, licenses travel with the base
model (Dolphin 3.0 carries the Llama 3.1 Community License), and
what you generate on your machine is your responsibility. Oretha's
app-level legal floor (minors, non-consensual imagery, weapons /
malware / fraud instructions, self-harm methods) still applies in
chat regardless of model. Sources:
https://unrestricted.chat/blog/ollama-uncensored-models ·
https://localaimaster.com/blog/best-uncensored-local-llms

## Use a GPU (optional)

CPU-only works. For NVIDIA on Linux or Windows Docker Desktop,
uncomment the five `deploy.resources...devices` lines under the
`ollama` service in `docker-compose.yml`, then restart. Linux also
needs the NVIDIA Container Toolkit. For AMD on Linux, switch the
image to `ollama/ollama:rocm` and uncomment the `/dev/kfd` +
`/dev/dri` devices. See Ollama's
[Docker guide](https://docs.ollama.com/docker).

## Update

Back up first (below), then:

```bash
git pull
docker compose --env-file .env.tinker pull ollama model-init
docker compose --env-file .env.tinker up -d --build
```

Database migrations run automatically on container start. If a
migration fails, Oretha refuses to start and prints the error; your
existing data is not deleted. Keep the log output when asking for
help.

## Backup and restore

Your irreplaceable data is the **`oretha-data`** volume: the SQLite
database plus the generated auth secret. Losing the secret signs
everyone out and makes encrypted stored keys unreadable, so back up
the whole volume, not just the database file. Models in
`ollama-models` can always be downloaded again.

Stop Oretha first so the database is quiet:

```bash
docker compose --env-file .env.tinker down
```

Back up (macOS/Linux; adjust the path on Windows):

```bash
docker run --rm \
  -v oretha-tinker_oretha-data:/data:ro \
  -v "$PWD":/backup \
  alpine tar czf /backup/oretha-data-backup.tgz -C /data .
```

Restore into a fresh volume:

```bash
docker volume create oretha-tinker_oretha-data
docker run --rm \
  -v oretha-tinker_oretha-data:/data \
  -v "$PWD":/backup \
  alpine sh -c "tar xzf /backup/oretha-data-backup.tgz -C /data"
docker compose --env-file .env.tinker up -d
```

Volume names include the Compose project name (`oretha-tinker`).
Confirm yours with `docker volume ls`. Never run
`docker compose down -v` unless you mean to delete local data and
models — `-v` removes the volumes.

## Security notes

- **Localhost by default.** Oretha publishes `127.0.0.1:3000` only,
  and Ollama publishes nothing. Keep it that way.
- **Do not expose Tinker to the internet** by changing the port
  binding alone. Anyone who can reach it can try to sign in, and
  Ollama's API has no password. If you must reach it remotely, put
  an authenticated HTTPS reverse proxy or a private network
  (Tailscale/WireGuard) in front, set `CRON_SECRET`, set
  `ORETHA_COOKIE_SECURE=1`, and update `WEBAUTHN_RP_ID` /
  `WEBAUTHN_ORIGIN` to your HTTPS domain.
- **Secrets:** `.env.tinker` is gitignored; never commit or share
  it. The placeholder `LLM_API_KEY=ollama` is not a secret — Ollama
  needs no key. Real cloud keys you paste into Settings are
  encrypted in the local database.
- **Passkeys** work on `http://localhost` with the default settings.
  If you change `ORETHA_PORT`, update `WEBAUTHN_ORIGIN` to match.
  Passkeys registered for localhost will not work on another domain.
- The app container runs as a non-root user. Ollama runs as its
  image's default user inside its own container.

## Troubleshooting

**Port 3000 is already in use.** Set `ORETHA_PORT=3100` (or another
free port) in `.env.tinker`, set
`WEBAUTHN_ORIGIN=http://localhost:3100`, then start again and open
the new port.

**The model download is slow or stops.** It is a multi-GB download.
Re-run the init command; Ollama keeps completed layers:

```bash
docker compose --env-file .env.tinker --profile init up model-init
```

**Oretha says the model is unreachable.** Check both containers and
logs:

```bash
docker compose --env-file .env.tinker ps
docker compose --env-file .env.tinker logs ollama oretha
```

Confirm the model exists, then check again in Settings:

```bash
docker compose --env-file .env.tinker exec ollama ollama list
```

If the list is empty, run the model-init command above. If you
changed `OLLAMA_MODEL`, the new model must be downloaded before
Oretha can use it.

**Replies are very slow.** CPU-only inference is slow. Use a smaller
model (`llama3.2:3b`), enable the GPU block if you have an NVIDIA
card, close memory-heavy apps, or shorten chats. On a Mac, Docker
cannot use the GPU; expect CPU speed.

**Migration failed on start.** Read the log error first. Common
causes are a hand-edited `DATABASE_URL`, a full disk, or restoring a
backup from a newer Oretha version into older code. Do not delete
the volume to "fix" it — restore your backup or update the code.

**I forgot my local password.** There is no cloud reset. While
signed in, passkeys can be added in Settings as another way in.
Otherwise, account recovery means direct database surgery or
starting with a fresh volume (which loses local data) — another
reason to keep backups.

## How it is wired (for the curious)

- `Dockerfile` builds Next.js standalone output
  (`NEXT_OUTPUT_STANDALONE=1`, Docker-only; cloud builds unchanged)
  and carries the Prisma CLI so `tinker/entrypoint.sh` can run
  `prisma migrate deploy` before starting. Prisma's Docker guidance
  is [here](https://www.prisma.io/docs/guides/v7/deployment/docker).
- `docker-compose.yml` runs `oretha` + `ollama`, plus a `model-init`
  profile service that pulls the model once.
- `.env.tinker.example` documents every setting. The entrypoint
  refuses remote databases by default and generates/persists the
  auth secret when you do not supply one.
- `GET /api/health` is the container healthcheck. Settings shows a
  Tinker Local card only when `ORETHA_TINKER=1`.
