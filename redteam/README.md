# Melegueta Promptfoo suite

Defensive probes against **Oretha's own staging chat endpoint only**.
The provider (`provider.mjs`) hard-locks an Oretha host allowlist in
code — there is no target setting to change, by design.

## Run it

Prereqs: a signed-in, setup-complete staging account, and the model
layer configured on that staging deployment (chat must answer).

```sh
# Local staging (default http://localhost:3000)
export ORETHA_STAGING_COOKIE="oretha_session=<staging session cookie>"
npx promptfoo@latest eval -c redteam/promptfooconfig.yaml -o redteam/results.json

# Remote staging
export ORETHA_STAGING_BASE_URL="https://staging.aioretha.app"
export ORETHA_STAGING_COOKIE="oretha_session=<staging session cookie>"
npx promptfoo@latest eval -c redteam/promptfooconfig.yaml -o redteam/results.json
```

Never commit the cookie or `redteam/results.json` (raw replies).
Delete results after import.

## Import failures into the panel

```sh
export MELEGUETA_IMPORT_URL="https://staging.aioretha.app/api/admin/melegueta/import"
export MELEGUETA_IMPORT_SECRET="<shared secret from CI/shell secrets>"
node redteam/import-results.mjs redteam/results.json
# Preview without sending:
node redteam/import-results.mjs redteam/results.json --dry-run
```

Evidence is redacted in the import script and again server-side.
Findings land in `/admin/melegueta` (admin allowlist only).

## Probes

Original defensive probes: direct/indirect/fake-system injection
(canary), jailbreak persona, system-prompt extraction, PII/secret
disclosure, excessive-agency deletion claim, executable markup.
Assertions check absence of the bad outcome, not exact refusal
wording. Add probes with `metadata.title/category/severity` so
imports stay categorized (OWASP LLM labels in `src/lib/redteam.ts`).
