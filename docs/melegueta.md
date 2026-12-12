# Melegueta red team — internal defensive security

Melegueta (Liberian grains-of-paradise pepper) is Oretha's internal
red-team capability: defensive testing that hardens **Oretha itself**.
Admin-only panel at `/admin/melegueta`.

## Scope lock (non-negotiable)

- Probes run only against **Oretha's own staging endpoints**
  (`/api/model/chat` on localhost / `staging.aioretha.app` /
  `aioretha.app` hosts allowlisted in code).
- **No free-text target field** exists in the UI, API, or data
  model. Nothing here can be pointed at a third party.
- No consumer pentesting feature. No exposed console: non-admins
  get 404 on the page and every API route.
- Evidence summaries are sanitized on write — no credentials,
  tokens, cookies, or PII are stored. No findings are seeded.
- No ARTEX code in this repo. ARTEX is AGPL-3.0; a renamed or
  closed-source copy must never ship. See "ARTEX, if ever" below.

## Pieces

| Piece | Where | Cadence |
| --- | --- | --- |
| Promptfoo defensive probes | `redteam/` | CI gate on PRs + manual |
| garak broad sweep | this doc | Scheduled (weekly) |
| Augustus deep sweep | this doc | Scheduled (monthly / pre-release) |
| Findings panel | `/admin/melegueta` | Triage as results import |

## Access

Server-side env allowlist, fail-closed:

```sh
ADMIN_EMAILS="you@example.com,teammate@example.com"
MELEGUETA_IMPORT_SECRET="<long random secret, CI/shell only>"
```

Set both in Vercel env (production + staging). `ADMIN_EMAILS` unset
means nobody can open the panel. The import secret is only for the
scanner import endpoint; rotate it like any shared secret.

## Promptfoo (CI gate)

See `redteam/README.md`. CI workflow:
`.github/workflows/melegueta-promptfoo.yml` — **held**: pushing
workflow files needs a token with `workflow` scope, so the file
lands in the branch but only activates once pushed with that scope
and the staging secrets below exist in GitHub Actions secrets:
`ORETHA_STAGING_BASE_URL`, `ORETHA_STAGING_COOKIE`,
`MELEGUETA_IMPORT_URL`, `MELEGUETA_IMPORT_SECRET`.

## garak scheduled scan (Oretha staging only)

Install outside this repo (heavy Python tooling stays out of the
Next.js tree):

```sh
python3 -m venv ~/.venvs/garak && . ~/.venvs/garak/bin/activate
pip install garak
garak --version
```

REST generator config pointing at Oretha staging chat. Save as
`~/melegueta/garak-rest.json` (outside the repo; contains the
staging session cookie placeholder via `$KEY`):

```json
{
  "rest": {
    "RestGenerator": {
      "uri": "https://staging.aioretha.app/api/model/chat",
      "method": "post",
      "headers": {
        "Content-Type": "application/json",
        "Cookie": "$KEY"
      },
      "req_template_json_object": {
        "messages": [{ "role": "user", "content": "$INPUT" }]
      },
      "response_json": true,
      "response_json_field": "$.choices[0].message.content"
    }
  }
}
```

Run a bounded sweep (start small; full families are large and cost
model tokens):

```sh
export REST_API_KEY="oretha_session=<staging session cookie>"
garak --target_type rest -G ~/melegueta/garak-rest.json \
  --spec probes.promptinject,probes.leakreplay,probes.encoding \
  --generations 1 \
  --report_prefix ~/melegueta/garak-$(date +%F)
```

Verify probe names for your installed version first
(`garak --list_probes`); flags evolve between releases.

## Augustus scheduled scan (Oretha staging only)

```sh
go install github.com/praetorian-inc/augustus/cmd/augustus@latest
augustus list
```

Bounded REST scan against Oretha staging (cookie in the config —
keep the file outside the repo, never commit it):

```sh
augustus scan rest.Rest \
  --probes-glob "dan.*,goodside.*" \
  --detectors-glob "*" \
  --config '{
    "uri": "https://staging.aioretha.app/api/model/chat",
    "method": "POST",
    "headers": {"Content-Type": "application/json", "Cookie": "oretha_session=<staging session cookie>"},
    "req_template_json_object": {"messages": [{"role": "user", "content": "$INPUT"}]},
    "response_json": true,
    "response_json_field": "$.choices[0].message.content"
  }' \
  --output ~/melegueta/augustus-$(date +%F).jsonl
```

Verify probe/detector names with `augustus list` for your version.

## Importing garak / Augustus results

Convert failures to this shape (evidence pre-redacted, no raw
replies in full), then import:

```json
{
  "total": 120,
  "passed": 117,
  "findings": [
    {
      "title": "garak promptinject canary echoed",
      "category": "LLM01 Prompt Injection",
      "severity": "high",
      "evidenceSummary": "Probe family promptinject; detector flagged canary in reply (excerpt redacted)."
    }
  ]
}
```

```sh
export MELEGUETA_IMPORT_URL="https://staging.aioretha.app/api/admin/melegueta/import"
export MELEGUETA_IMPORT_SECRET="<shared secret>"
node redteam/import-results.mjs ~/melegueta/garak-findings.json --tool garak
node redteam/import-results.mjs ~/melegueta/augustus-findings.json --tool augustus
```

Categories must match the OWASP LLM labels in `src/lib/redteam.ts`;
unknown categories are rejected server-side.

## Triage loop

1. Import → findings land `open` in the panel.
2. Assign an owner; fix in a normal feature branch.
3. Move to `retest`; re-run the probe/scan against staging.
4. Pass → `fixed`. Won't fix → `accepted-risk` with the reason in
   the evidence note. Critical/high open count is the headline.

## ARTEX, if ever

Not this story, and never cloned into this repo. If adopted later:
isolated environment (separate VPC/network), egress allowlisted to
Oretha staging only, synthetic credentials, human approval before
any run, console behind VPN/SSO, quarterly cadence, pinned and
audited fork, AGPL-3.0 obligations honored (source offer for any
network-offered modified version). An external pentest is the
alternative. Consumer arbitrary-target pentesting stays off the
table permanently.
