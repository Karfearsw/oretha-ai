# Oretha AI — Windows desktop (Tauri v2)

Remote-shell desktop app loading https://aioretha.app. Sign-in goes
through the system browser (passkeys never run in the webview) and
returns via the `oretha://` deep link.

Full architecture, release steps, signing/Store paths, and owner
steps: [`docs/windows-desktop.md`](../docs/windows-desktop.md).
Auth contract: `docs/desktop-auth-handoff.md` (step 6 branch).

Builds run in CI (`.github/workflows/desktop-windows.yml`) on
`desktop-v*` tags — a Windows installer cannot be built on Linux.
Nothing here is downloadable until a signed release is published;
the landing page stays "Coming soon" until then.
