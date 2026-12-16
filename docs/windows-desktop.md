# Oretha AI for Windows — desktop app

Status: scaffold + Pilot companion merged to main (Dec 2026). **Nothing is
downloadable yet** — Rust not yet compiled/verified on real Windows, no signed release. The landing page correctly says "Coming soon"
until a signed release is actually published — flip that button only
then.

## Architecture: remote shell (and why)

The desktop app is a Tauri v2 shell whose main window loads
`https://aioretha.app` in the system WebView2 (Chromium). Reasons,
from the step-6 handoff contract (`docs/desktop-auth-handoff.md`):

- The session is a cookie on the `aioretha.app` origin. A remote
  shell holds it naturally; a bundled-UI app (`tauri://localhost`)
  cannot, and would need a token-storage design review first.
- Passkeys only work on the real origin, so sign-in happens in the
  **system browser** and returns a one-time code via
  `oretha://auth/callback?code=…`. The app exchanges the code with a
  `fetch()` evaluated inside the webview so `Set-Cookie` lands in the
  webview jar, then navigates to `/hub`. Paste-code fallback lives in
  the Account menu. Codes are never logged.
- Every web deploy (fork sync → Vercel) updates the desktop app's UI
  with no desktop release. The adaptive shell's sidebar layout is the
  desktop layout.
- Tauri installer is ~1–10 MB vs Electron's ~80–150 MB; WebView2 is
  already on Windows 10/11 (the bundle uses the download bootstrapper
  for older machines).

Trade-offs, stated plainly: the app needs an internet connection
(offline is the PWA's job), and native features are limited to the
menu, deep links, and updater. Identifier: `app.aioretha.desktop`
(reverse-DNS of the canonical domain; changing it later breaks
updater continuity and the deep-link registration, so it is set once,
now).

Security shape: the main window loads a remote origin and has **no
Tauri capability**, so the web app cannot reach native IPC. Only the
local paste-code window can invoke the single `submit_code` command.
Incoming `oretha://` URLs are validated against a fixed allowlist
(`auth/callback` with a well-shaped code, `auth/start` with no
parameters); everything else is ignored.

## Layout

```
desktop/
  ui/                  local pages (offline splash, paste-code window)
  src-tauri/
    tauri.conf.json    window, bundle, deep-link, updater config
    Cargo.toml         tauri 2 + deep-link/single-instance/opener/updater
    capabilities/      paste-window-only IPC grant
    icons/             generated from public/icons/icon-512.png
    src/lib.rs         menu, deep links, exchange, sign-in banner
.github/workflows/desktop-windows.yml   CI: Linux check + Windows build
```

## Building and releasing

A Windows installer can only be built on Windows. CI does it:

1. Merge `feature/tauri-desktop` (owner tap), sync the fork as usual
   for web changes (desktop releases themselves come from GitHub).
2. Tag a release: `git tag desktop-v0.1.0 && git push origin desktop-v0.1.0`
   — or run the **Desktop (Windows)** workflow manually.
3. The workflow runs a Linux check job (config validity, `cargo
   check`), then builds MSI + NSIS installers on `windows-latest`,
   uploads them as artifacts, and drafts a GitHub Release on tags.
4. Test the installer on a real Windows machine: install, first
   launch, browser sign-in round trip, paste-code fallback, second
   launch focusing the running app, uninstall.
5. Publish the release, then flip the landing-page Windows button
   from "Coming soon" to the real download.

Without signing secrets the workflow still succeeds and produces
**unsigned** installers. Windows SmartScreen will warn on those.
Do not offer unsigned builds as the public download.

## Signing and distribution — two paths

### A. Microsoft Store (recommended first)

- Developer account: **no registration fee** for Individual or
  Company accounts created through the current flow at
  storedeveloper.microsoft.com (former $19/$99 fees removed
  Sep 2025 / May 2026). Identity/business verification still
  applies, and an Individual account cannot later convert to Company
  — choose Company if publishing as the business.
  Source: https://learn.microsoft.com/en-us/windows/apps/publish/faq/open-developer-account
- Signing nuance: the Store re-signs **MSIX** packages for free.
  Tauri produces MSI/NSIS, and MSI/EXE submissions must be signed
  with your own certificate from a trusted CA. So the Store path is
  either (a) package as MSIX (extra packaging work, free signing), or
  (b) submit the signed MSI/EXE from path B. Decide before submitting;
  do not assume "Store = free signing" for an MSI.
- Store review, listing assets (screenshots, description, privacy
  policy URL) are owner steps. The `/privacy` page is still an open
  audit item and likely a submission blocker.

### B. Direct download (GitHub Releases / site button)

- Sign with **Azure Artifact Signing** (formerly Trusted Signing):
  Basic plan **$9.99/month** for up to 5,000 signatures, then
  $0.005/signature. Needs a paid Azure subscription (free/trial not
  supported) and identity validation; individuals are eligible in
  the US/Canada, organizations in more regions.
  Source: https://azure.microsoft.com/en-us/pricing/details/artifact-signing/
- The CI workflow already contains the signing step, gated on these
  repo secrets: `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`,
  `AZURE_TENANT_ID`, `AZURE_SIGNING_ENDPOINT`,
  `AZURE_SIGNING_ACCOUNT`, `AZURE_CERT_PROFILE`. Add them and the
  next tagged build signs automatically.
- EV certificates no longer bypass SmartScreen reputation (removed
  2024) — do not pay EV prices expecting instant trust. Reputation
  builds with signed downloads over time.

### Auto-updater

Wired to GitHub Releases (`latest.json`) but inert until the owner
generates the updater keypair:

```sh
# On a machine with the Tauri CLI:
cargo tauri signer generate -w ~/.tauri/oretha.key
```

Paste the **public** key into `plugins.updater.pubkey` in
`tauri.conf.json` (replacing the placeholder), and store the private
key + password as repo secrets `TAURI_SIGNING_PRIVATE_KEY` /
`TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Never commit the private key.
Until then "Check for updates" is a silent no-op by design.

## Owner steps to first downloadable release

1. Tap to merge `feature/tauri-desktop`; fork-sync for any web-side
   dependency (handoff branch + DB migrations must be live first, or
   sign-in exchange will error).
2. Decide Store (MSIX packaging vs signed MSI) and/or direct download.
3. Direct: create Azure Artifact Signing account ($9.99/mo Basic),
   pass identity validation, add the six `AZURE_*` secrets.
   Store: open Partner Center account (free), reserve the app name,
   prepare listing + privacy policy.
4. Generate updater keypair; paste public key; add signing secrets.
5. Tag `desktop-v0.1.0`; let CI build; test on real Windows.
6. Publish the release / Store listing.
7. Flip the landing-page Windows button from "Coming soon" to the
   real download — only after step 6 is verified live.

## Known limits

- Needs internet; no offline mode (PWA covers that).
- Windows only in v1. macOS/Linux would reuse this project but need
  their own signing/notarization decisions.
- The sign-in banner injection targets `/signin`; if that route's
  markup changes, the banner still renders (it is self-contained),
  but re-check it after sign-in page redesigns.
