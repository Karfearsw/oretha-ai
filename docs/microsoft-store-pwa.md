# Microsoft Store readiness — Oretha PWA

Status as of Dec 12, 2026. The code side is done on branch
`feature/pwa-store`; everything below marked **Owner** needs the
owner (accounts, identity, screenshots, submission). Nothing here
has been submitted.

Honest framing: the Store listing would package the **installable
web app** (PWA) for Windows. The native Windows desktop app
(Tauri, build-order step 7) is a separate later build and stays
"Coming soon" until it ships. A Store PWA listing does not change
that claim.

## Already in place (code)

- Web app manifest (`src/app/manifest.ts`): name, short_name,
  description, `id`, `start_url` `/hub`, `scope` `/`, standalone
  display, brand theme/background colors, 192/512 icons in both
  `any` and `maskable` purposes, categories, and shortcuts to
  `/forge` and `/muse-dashboard`.
- Conservative service worker (`public/sw.js`): network-first
  navigations with a static offline page, cache-first only for
  immutable static assets, never caches `/api` or authenticated
  content. Kill switch documented in the file (`?sw=off`).
- Install UX in the Hub (install prompt where supported, iOS
  Add-to-Home-Screen instructions otherwise).

## Owner steps to submit

1. **Developer account (Owner).** Create a Microsoft Partner Center
   developer account and complete identity verification (government
   ID + selfie for individuals; business verification for
   companies). Recent reporting says registration fees were
   removed for individuals in September 2025 and companies in
   May 2026, with no registration fee for new accounts; older
   sources still cite a $19 one-time individual fee, so confirm
   the current fee during sign-up before paying anything.
   Sources: https://scienceofapps.com/blog/where-to-launch-web-apps/
   and https://progressivewebapps.com/installation/app-stores/
   and https://www.mobiloud.com/blog/publishing-pwa-app-store/
2. **Reserve the app name (Owner).** In Partner Center, reserve
   "Oretha AI" (or chosen listing name). This issues the Package
   Identity Name, Publisher ID, and Publisher Display Name — these
   exact strings go into the package; mismatches fail upload.
3. **Package with PWABuilder (Owner, after this branch is live).**
   Enter the production URL at PWABuilder, fix any report-card
   action items, choose the Windows/Microsoft Store package, and
   enter the Partner Center identity strings from step 2. Download
   the generated package (`.msixbundle` / `.classic.appxbundle`).
   Manifest changes later require generating a new package; web
   content updates do not require resubmission.
   Source: https://progressivewebapps.com/installation/app-stores/
4. **Screenshots (Owner — none exist yet, none fabricated).**
   At least one screenshot is required; four or more recommended.
   Desktop screenshots must be PNG, 1366×768 or larger (4K
   3840×2160 supported), ≤50 MB. Capture real Oretha screens at
   desktop width — phone screenshots are not a substitute for the
   desktop listing. Also add the same captures to the manifest
   `screenshots` array in `src/app/manifest.ts` once they exist.
   Source: https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/pwa/screenshots-and-images
5. **Store listing (Owner).** Required: description, category,
   screenshots, Store logo (required for some OS versions),
   pricing/availability (markets + visibility), and a privacy
   policy URL (Oretha collects account data, so expect to need
   one — note the public site currently has no /privacy page;
   that is an open audit item and likely a submission blocker).
   Age-rating questionnaire and support contact info are part of
   the submission flow.
   Source: https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/pwa/create-app-submission
6. **Submit for certification (Owner).** Upload the package in
   Partner Center, complete the listing, submit. Review is
   typically reported at 24–48 hours; treat that as an estimate,
   not a promise.
   Source: https://scienceofapps.com/blog/where-to-launch-web-apps/

## Known blockers / watch-outs

- **No privacy policy page yet** (`/privacy` 404s — open audit
  item). Likely required for the listing; build before submitting.
- **No screenshots yet** — step 4 above.
- **Core AI billing** (build-order step 1) is still pending; a
  Store listing that launches into a broken chat invites bad
  reviews and possible certification issues. Sequence the
  submission after chat answers.
- **Deploy path:** production deploys from the fork
  `oceanluxe/oretha-ai`; this branch must reach the live site
  (merge + fork sync, per the BMAD checklist deploy-path gate)
  before PWABuilder can package it — PWABuilder reads the live
  manifest and service worker.
- Store commerce/payment policies apply to web content inside the
  package; if paid plans launch, re-check how purchases are gated
  in the Store build.
