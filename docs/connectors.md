# Oretha connectors

Connectors live in **Profile → Connections** (jump card at the top of
Profile, or scroll to the Connections area). One hub, three tabs:
**Connectors** (the 38 profiles), **MCP servers** (tool servers you can
save a setup for), and **Programs** (which part of Oretha each connection
feeds — task board, mailroom, dashboard, office, media, workflows, chat
models). Every catalog entry has an inline brand mark (drawn locally, no
hotlinked logos; multi-colour marks sit on white tiles, white glyphs
never sit on pale tiles, so marks read at card size in light and dark
themes), a profile (category, what it enables, permission asked, guided
setup, used-by programs), and an honest status:

- **Connected** — credentials were verified live, or a Google grant exists
  with the relevant scope.
- **Available** — the setup flow is built and can be used now.
- **Setup needed** — code is built, but the owner must finish provider app
  registration / server env vars first.
- **Coming soon** — profile only. Oretha cannot connect it yet, usually
  because a provider app review is required.
- **Needs attention** — it was connected, but the latest live health check
  failed.

Nothing is shown as Connected from catalog data alone.

The primary flow is the **Connect something** wizard, which leads the
Connections surface as a hero: brand-icon row, plain-language goal tiles
(each with its brand mark — tapping one lands on the connector picks),
and a Start button. Steps: pick a goal → pick a connector (search
covers all 38 profiles; recommended ones for the goal sort first) →
review what it enables, the permission asked, and the programs it feeds
→ connect (Google sign-in, API-key form with live validation, webhook
creation, or the mailroom) → live test and done, with connect-another.
The full search/filter catalog stays browsable in the Connectors tab
below the hero, and disconnect/health/detail flows live there
unchanged. Wizard and catalog share the same connect controls and API,
so validation and honest states are identical in both. With nothing
connected, the hero says so and guides into the wizard; a search with
no matches offers the wizard and a clear-search reset.

Signed out, the landing page's Inside-your-account section carries a
**Connect your tools** preview card: real brand marks from this same
catalog (count read from the catalog, not hardcoded), the wizard
described in plain language, and a Rolling out badge. Connectors
themselves stay a signed-in surface.

## MCP servers

The **MCP servers** tab lists known MCP tool servers (Filesystem,
GitHub, Slack, Postgres, Browser, Memory, Fetch, Google Drive) with
brand marks, what each enables, and setup steps. Status is honest:

- **Available via config** — you can save the server's setup now: name,
  command (or web address), arguments, and env keys. Env values are
  AES-256-GCM-encrypted at rest with the connector scheme and are never
  returned to the browser — only key names are shown back.
- **Coming soon** — profile only (Browser needs the computer companion;
  Drive MCP adds nothing over the Google connector today).
- **Saved · not running yet** — Oretha does not run MCP servers yet, so
  a saved setup is never shown as Connected. Check status records that
  plainly instead of faking a pass; it becomes a real check when the
  MCP runtime rolls out.

People can also add their own server (any command or https address)
through the same form. Catalog data: `src/lib/mcpCatalog.ts`; storage:
`src/lib/mcpServers.ts` + `McpServer` table (migration
`20261216120000_mcp_servers`, applied by the self-migrating build);
API: `/api/connectors/mcp` (GET catalog + saved, POST save, PUT honest
health stub, DELETE remove). Pre-migration, the tab still lists the
catalog with a Setup finishing note.

## Programs (used by)

`CONNECTOR_USED_BY` in `src/lib/connectorCatalog.ts` maps every profile
to the Oretha programs it feeds; the catalog API returns it as `usedBy`
plus an explicit `icon` id on all 38 profiles. Some feeds are live
today (GitHub/Linear → task board sync, AgentMail → mailroom, model
keys → chat); the Programs tab says the rest are verified and ready
for workflows/briefings as those roll out — it never claims a live
feed that does not exist.

If a deploy's database migration has not landed yet, the catalog
still lists all 38 profiles with a **Setup finishing** status and a
plain-language banner instead of erroring; connecting opens again
once the migration lands (the build now migrates automatically —
see README "Deploying").

## Catalog

| Connector | Category | Auth | Status before user connects |
|---|---|---|---|
| Google | Google | OAuth | Setup needed until Google env vars exist |
| Gmail | Google | Google OAuth scope | Setup needed / Available with Google |
| Google Calendar | Google | Google OAuth scope | Setup needed / Available with Google |
| Google Drive | Google | Google OAuth scope | Setup needed / Available with Google |
| YouTube | Google | Google OAuth scope | Setup needed / Available with Google |
| GitHub | Work & code | API key / token | Available |
| Linear | Work & code | API key | Available |
| Slack | Communication | Bot token | Available |
| Discord | Communication | Bot token | Available |
| Notion | Work & code | Integration token | Available |
| Airtable | Work & code | Personal access token | Available |
| AgentMail | Communication | Mailbox setup | Available |
| Stripe | Finance | Restricted/secret key | Available |
| HubSpot | CRM & sales | Private-app token | Available |
| Salesforce | CRM & sales | Instance URL + access token | Available |
| Shopify | Commerce | Shop domain + Admin API token | Available |
| WooCommerce | Commerce | Store URL + consumer key/secret | Available |
| WordPress | Commerce | Site URL + username + app password | Available |
| X (Twitter) | Social & video | Bearer token, read-only | Available |
| LinkedIn | Social & video | OAuth | Coming soon |
| Facebook (Meta) | Social & video | OAuth | Coming soon |
| Instagram | Social & video | OAuth | Coming soon |
| TikTok | Social & video | OAuth | Coming soon |
| Zoom | Meetings & scheduling | Server-to-Server OAuth credentials | Available |
| Calendly | Meetings & scheduling | Personal access token | Available |
| QuickBooks | Finance | OAuth | Coming soon |
| Telnyx | Communication | API key | Available |
| n8n | Automation | Instance URL + API key | Available |
| Zapier | Automation | Outbound Catch Hook | Available |
| Make | Automation | Outbound custom webhook | Available |
| Webhook | Automation | Inbound generated secret | Available |
| REST API | Automation | Base URL + key header | Available |
| Vercel | Data & infrastructure | API token | Available |
| Neon | Data & infrastructure | API key | Available |
| Groq | AI models | API key | Available |
| OpenAI | AI models | API key | Available |
| Anthropic | AI models | API key | Available |
| GitHub (OAuth) | Work & code | OAuth | Coming soon |

## Setup patterns

### API key / token

The profile sheet shows provider-specific fields and plain-language steps.
Oretha calls a safe provider endpoint before saving. Invalid credentials
are rejected and do not create a Connected row. Multi-field credentials
(Shopify, WooCommerce, WordPress, Salesforce, Zoom, n8n, REST API) are
stored as one encrypted JSON bundle.

User-supplied URLs are HTTPS-only. Localhost, private/reserved IP
addresses, embedded URL credentials, and redirects during validation are
rejected. Zapier hooks must use `hooks.zapier.com`; Make hooks must use a
Make/Integromat host; Shopify must use a `*.myshopify.com` domain.

### OAuth

Google is the first complete OAuth connector. See
[`connectors-google.md`](./connectors-google.md). The flow uses:

- authorization-code grant;
- PKCE (`S256`);
- a random, single-use, ten-minute state value stored hashed in the
  database and bound to the signed-in Oretha user;
- incremental scope requests;
- offline access and refresh-token handling;
- encrypted token storage;
- revoke-on-disconnect.

LinkedIn, Meta/Facebook, Instagram, TikTok, QuickBooks, and GitHub OAuth
remain Coming soon until their provider apps and reviews exist. Their
profiles explain that plainly instead of offering a dead Connect button.

### Inbound webhook

Profile → Connectors → Webhook generates:

- `POST /api/connectors/webhook/<connector-id>`
- a random secret shown once;
- required header `x-oretha-webhook-secret`.

Send JSON such as `{ "event": "order.created", "id": "123" }`. Oretha
records event count, last event type, and last receipt time. It does not
execute arbitrary actions from an unauthenticated payload. “Send test
ping” exercises the real endpoint with the stored secret. Creating a new
secret invalidates the old one. Disconnect deletes the credential, after
which the endpoint returns a generic 404.

### Outbound webhook

Zapier and Make use the reverse direction: the user pastes a Catch Hook /
custom-webhook URL, Oretha sends one clearly labelled `connector.test`
event, and only then saves Connected. Health re-check sends another
labelled test event.

### Health and disconnect

Connected profiles expose **Check connection**. API-key connectors repeat
their provider validation; Google refreshes access if needed and checks
each granted service; webhook sends a test ping. Disconnect always asks
for confirmation. Google disconnect revokes the grant at Google when
possible and deletes local tokens either way.

## Credential storage

Connector credentials reuse the existing Oretha secret scheme:

- AES-256-GCM encryption;
- key derived with SHA-256 from `AUTH_SECRET` with the existing
  `oretha-mailbox:` namespace;
- ciphertext, IV, and auth tag stored in `Connector.tokenCipher`,
  `Connector.iv`, and `Connector.authTag`;
- plaintext credentials are never returned by the catalog API and are
  never logged.

The connectors migration adds auth type, status, granted scopes, account
identity, token expiry, and health fields to `Connector`, plus a
short-lived `ConnectorOAuthState` table for OAuth state/PKCE verifiers.
PKCE verifiers are encrypted with the same AES-256-GCM scheme; state
values are stored only as SHA-256 hashes.

Rotating `AUTH_SECRET` without re-encrypting stored rows will make
existing connector, mailbox, and BYOK credentials unreadable. Treat it as
a data-encryption key, not a disposable session secret.

## Owner setup by provider

### Google / YouTube

Complete the Google Cloud steps in
[`connectors-google.md`](./connectors-google.md), then set:

```text
GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET
```

Optional:

```text
GOOGLE_REDIRECT_URI=https://aioretha.app/api/connectors/google/callback
SHOPIFY_API_VERSION=2026-07
```

No other connector needs server env vars for the current setup flows;
users bring their own keys/tokens.

### Meta — Facebook and Instagram

Owner steps before these can leave Coming soon:

1. Create a Meta developer app.
2. Add Facebook Login / Instagram platform products as applicable.
3. Configure the production redirect URI and privacy/data-deletion URLs.
4. Request only the Page/Instagram permissions Oretha actually uses.
5. Complete Meta app review and business verification if Meta requires
   it for the requested permissions.
6. Add server env vars for the Meta app ID/secret and implement the OAuth
   callback against the approved scopes.

Review timing is controlled by Meta and can require multiple rounds;
do not promise users a date. Until approval exists, the honest status is
Coming soon.

### X

The current X connector is read-only bearer-token access and needs no
Oretha server app. Posting or acting as a user requires a separate X
OAuth 2.0 user-context flow, an X developer app with the right access
tier, and user consent for write scopes. That is not claimed by the
current profile.

### LinkedIn

Owner steps:

1. Create a LinkedIn developer app tied to the company Page.
2. Request the specific LinkedIn products/permissions Oretha needs.
3. Complete LinkedIn review for restricted products.
4. Add client ID/secret env vars and the OAuth callback.

Until product approval exists, LinkedIn stays Coming soon.

### TikTok

Owner steps:

1. Create a TikTok developer app.
2. Configure Login Kit / Content Posting API products as applicable.
3. Submit the exact scopes and demo flow for TikTok review.
4. Add client key/secret env vars and the OAuth callback after approval.

Posting permissions are review-gated; TikTok stays Coming soon until the
approved scopes are real.

### QuickBooks

Owner steps:

1. Create an Intuit developer app.
2. Configure production redirect URI, privacy, EULA, and disconnect URLs.
3. Complete Intuit production-key review.
4. Add client ID/secret env vars and company/realm handling.

QuickBooks stays Coming soon until production keys exist.

### GitHub OAuth

The token connector works today. Browser OAuth needs a registered GitHub
OAuth app or GitHub App, callback URL, client ID/secret env vars, and a
scope decision. It remains Coming soon rather than duplicating the token
flow with a dead button.

## Verification limits

Catalog rendering, invalid-key rejection, Google authorize-URL
construction, OAuth state handling, webhook test ping, and disconnect can
be smoke-tested locally. Real provider verification still needs real
accounts/keys for each Available connector and a real Google Cloud OAuth
client for Google consent, refresh, revoke, and YouTube quota behavior.
