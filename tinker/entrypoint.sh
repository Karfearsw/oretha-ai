#!/bin/sh
# Tinker Local entrypoint: prepare local data, apply database
# migrations, then start Oretha. Fails loudly instead of starting
# against a half-migrated database.
set -eu

mkdir -p /data

# ── Local defaults (compose/env can override every one) ──────────
export ORETHA_TINKER="${ORETHA_TINKER:-1}"
export DATABASE_URL="${DATABASE_URL:-file:/data/oretha.db}"
export LLM_PROVIDER="${LLM_PROVIDER:-ollama}"
# Ollama needs no real key; the model layer requires a non-empty
# value, so this harmless placeholder is the local default.
export LLM_API_KEY="${LLM_API_KEY:-ollama}"
export LLM_BASE_URL="${LLM_BASE_URL:-http://ollama:11434/v1}"
export LLM_MODEL="${LLM_MODEL:-${OLLAMA_MODEL:-qwen3:4b}}"
export WEBAUTHN_RP_ID="${WEBAUTHN_RP_ID:-localhost}"
export WEBAUTHN_ORIGIN="${WEBAUTHN_ORIGIN:-http://localhost:${ORETHA_PORT:-3000}}"

# Tinker's promise is local data. Refuse a remote database unless the
# owner explicitly opts out of that promise.
case "$DATABASE_URL" in
  file:*) ;;
  *)
    if [ "${ORETHA_TINKER_ALLOW_REMOTE_DB:-}" != "1" ]; then
      echo "Tinker Local: DATABASE_URL is not a local file ($DATABASE_URL)." >&2
      echo "Tinker keeps data on this computer. Use file:/data/oretha.db," >&2
      echo "or set ORETHA_TINKER_ALLOW_REMOTE_DB=1 if you really mean it." >&2
      exit 1
    fi
    echo "Tinker Local: WARNING — remote DATABASE_URL allowed by override." >&2
    ;;
esac

# ── Auth secret ───────────────────────────────────────────────────
# Use the owner's AUTH_SECRET when set to a real value. Otherwise
# generate one on first start and keep it in the data volume, so
# sessions and encrypted keys survive restarts. Back up the volume:
# losing this secret signs everyone out and orphans encrypted keys.
case "${AUTH_SECRET:-}" in
  ""|change-this*|replace-with*|build-only*)
    SECRET_FILE=/data/.auth-secret
    if [ ! -s "$SECRET_FILE" ]; then
      umask 077
      node -e "process.stdout.write(require('crypto').randomBytes(48).toString('base64url'))" > "$SECRET_FILE"
      chmod 600 "$SECRET_FILE" || true
      echo "Tinker Local: generated a local auth secret in the data volume."
    fi
    AUTH_SECRET="$(cat "$SECRET_FILE")"
    export AUTH_SECRET
    ;;
esac
if [ "${#AUTH_SECRET}" -lt 32 ]; then
  echo "Tinker Local: AUTH_SECRET is too short (use 32+ characters," >&2
  echo "or leave it blank and Tinker will generate one locally)." >&2
  exit 1
fi

# ── Database migrations ───────────────────────────────────────────
echo "Tinker Local: applying database migrations…"
if ! node ./node_modules/prisma/build/index.js migrate deploy; then
  echo "Tinker Local: database migration FAILED — Oretha was not started." >&2
  echo "Check the error above, your DATABASE_URL, and that the data" >&2
  echo "volume is writable. Your existing data was not deleted." >&2
  exit 1
fi

echo "Tinker Local: starting Oretha (model: $LLM_MODEL via $LLM_BASE_URL)"
exec "$@"
