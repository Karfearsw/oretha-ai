# Desktop auth handoff — contract for the Tauri app (step 7)

Status: web/server side built on `feature/passkey-handoff`. The desktop
app does not exist yet; this document is the exact contract it plugs
into, so step 7 needs no guesswork. Nothing here is live until the
branch merges, the fork syncs (production deploys from
`oceanluxe/oretha-ai`), and the DB migration runs — see "Going live".

## Why this exists

Passkeys must never run inside the desktop webview. The bundled origin
(`tauri://localhost`) can never match the RP ID `aioretha.app`, so a
WebAuthn ceremony in the webview always fails and passkey-only users
would be locked out. The desktop app therefore signs the user in
through the **system browser**, where the passkey ceremony runs on the
real origin, and receives a one-time code back through a deep link.

## The flow

1. Desktop app opens the system browser to the handoff page (URL below).
2. User signs in there — passkey first, email/password backup. If the
   browser already holds an Oretha session, the page offers
   "Continue to the app" instead of the forms.
3. The page requests a one-time code from the server and redirects the
   browser to the deep link `oretha://auth/callback?code=…`. It also
   shows "You're signed in — return to Oretha", an "Open the Oretha
   app" button (same deep link), and a copy-the-code fallback.
4. Desktop app captures the deep link, extracts `code`, and calls the
   exchange endpoint. On success the response sets the standard
   `oretha_session` cookie — the same session password login issues.
5. The app is signed in. The code is burned; it can never be reused.

If the deep link doesn't fire (app not registered, browser blocked the
jump), the user copies the code from the page and pastes it into the
app, which calls the same exchange endpoint. The app should therefore
offer a "paste sign-in code" field on its signed-out screen.

## URLs

| Purpose | URL |
| --- | --- |
| Handoff page (open in system browser) | `https://aioretha.app/auth/handoff?client=desktop` |
| Issue code (browser page only) | `POST https://aioretha.app/api/auth/handoff/issue` |
| Exchange code (desktop app) | `POST https://aioretha.app/api/auth/handoff/exchange` |
| Deep link back to the app | `oretha://auth/callback?code=<code>` |

Rules:

- Always use the canonical domain `aioretha.app`, never `www.` —
  passkeys and code issuance are locked to the canonical origin.
- `client` is an allowlist (`desktop` today). Unknown values get an
  "app isn't supported yet" page and no code.
- The deep-link scheme is fixed server-side. There is no redirect
  parameter anywhere in the flow; do not add one.

## Exchange endpoint

Request:

```http
POST /api/auth/handoff/exchange
Content-Type: application/json

{ "code": "<code from deep link or paste>", "client": "desktop" }
```

Success — `200`, session cookie set, no token in the body:

```http
Set-Cookie: oretha_session=<jwt>; HttpOnly; SameSite=Lax; Secure; Path=/; Max-Age=2592000
Cache-Control: no-store

{ "user": { "id": "…", "email": "…", "name": "…" } }
```

Failure — every failure is identical, by design (unknown, expired,
replayed, wrong client, and malformed codes are indistinguishable):

```http
401  { "error": "That sign-in code didn't work. Go back to your browser and sign in again." }
429  { "error": "Too many tries. Wait a few minutes, then sign in again in your browser." }
```

Show the `error` string to the user as-is; it is written in plain
language. On `401`, send the user back to step 1 for a fresh code —
never retry the same code (it is burned on first presentation,
success or failure).

## Code properties

- 256-bit random, base64url. Only its SHA-256 hash is stored.
- Single-use: deleted the moment it is presented, even on failure.
- 5-minute expiry. The handoff page shows an expired state and a
  "Get a new code" button after that.
- Bound to the user who signed in and to `client`. Issuing a new code
  invalidates older unconsumed codes for the same user + client.
- Never logged server-side; `Cache-Control: no-store` on issue and
  exchange responses; the handoff page sends `Referrer-Policy:
  no-referrer` and is `noindex`.
- Exchange failures are rate-limited per caller (10 failures / 10
  minutes, then a 10-minute lockout). Buckets are HMACs of the IP;
  raw IPs are not stored.

## Tauri-side steps (step 7 checklist)

1. **Register the `oretha://` protocol** with the OS (Tauri deep-link
   plugin, `schemes: ["oretha"]`), including single-instance handling
   so a callback focuses the running app instead of opening a second
   copy. Handle both cold start (app launched by the link) and warm
   start (link arrives while running).
2. **Open the system browser** (shell/opener plugin — never the
   webview) to `https://aioretha.app/auth/handoff?client=desktop`.
3. **Capture the callback** `oretha://auth/callback?code=…`, extract
   `code`, and validate its shape before use (base64url, ~43 chars).
   Treat any other `oretha://` URL as untrusted input.
4. **Call the exchange endpoint from a context that will hold the
   `aioretha.app` cookie.** The session is a cookie, not a body token:
   - If the app is a remote shell loading `https://aioretha.app` in the
     webview, call exchange with `fetch` from the webview
     (`credentials: "include"`) so `Set-Cookie` lands in the webview's
     cookie jar, then navigate to `/hub`.
   - If the app bundles its UI locally (`tauri://localhost`), the
     cookie cannot attach to that origin. That architecture needs a
     deliberate token-storage design review before step 7 ships — do
     not improvise bearer-token storage, and do not ask the server to
     return the JWT in the body without that review.
5. **Paste-code fallback:** signed-out screen offers "Paste sign-in
   code", calling the same exchange endpoint.
6. **Signed-out state:** if `/api/auth/me` returns no user (cookie
   expired after 30 days, or signed out), return to step 2. Never
   attempt a passkey ceremony in the webview as a fallback.
7. **Never log the code** (app logs, crash reports, analytics). It is
   a live credential for up to 5 minutes.

## Going live (owner/dev steps)

1. Merge `feature/passkey-handoff` (owner tap), then sync the fork:
   production deploys from `oceanluxe/oretha-ai`, so a fork-sync PR
   (Karfearsw:main → oceanluxe:main) must merge before this is live —
   unless Vercel has been repointed at Karfearsw/oretha-ai by then.
2. Run `prisma migrate deploy` against the production (Turso) DB —
   migration `20261212180000_add_auth_handoff_codes`, together with
   the still-pending passkey migration
   `20261212174000_add_passkey_credentials` if it has not run yet.
   Until the tables exist, issue/exchange return errors; normal
   password and passkey sign-in are unaffected.
3. No new env vars. Issuance reuses the passkey RP origin rules
   (`WEBAUTHN_RP_ID` / `WEBAUTHN_ORIGIN` overrides apply the same way
   for staging domains).
4. End-to-end deep-link test needs the real Tauri app (step 7). Until
   then the copy-code path can be exercised manually against the
   exchange endpoint.
