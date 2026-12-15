# Google connector: Gmail, Calendar, Drive, and YouTube

## The short answer

YouTube does not have a separate Oretha login. YouTube, Gmail, Google
Calendar, and Google Drive all sit behind **one Google OAuth grant**.
The user chooses services in Oretha, Google shows one consent screen for
exactly those permissions, and Oretha stores one encrypted Google token
bundle.

That is why the catalog has a parent **Google** profile plus Gmail,
Calendar, Drive, and YouTube service profiles. A service shows Connected
only when the stored Google grant actually contains that service's scope.

Google documents the web-server OAuth flow, offline access, refresh, and
revocation here:
<https://developers.google.com/identity/protocols/oauth2/web-server>

YouTube uses the same Google OAuth 2.0 system; its authorization guide is:
<https://developers.google.com/youtube/data/guides/authentication>

## How Oretha's flow works

1. User opens Profile → Connectors → Google, Gmail, Calendar, Drive, or
   YouTube.
2. User toggles only the services wanted now. Optional write permissions
   are separate toggles and default off.
3. Oretha creates a random OAuth state and PKCE verifier. The state is
   stored hashed, bound to the signed-in user, expires in ten minutes,
   and is burned on first callback presentation. The PKCE verifier is
   encrypted at rest.
4. Oretha redirects to Google with:
   - `access_type=offline` so Google can issue a refresh token;
   - `include_granted_scopes=true` for incremental authorization;
   - `prompt=consent`;
   - PKCE `S256`;
   - only identity scopes plus the selected service scopes.
5. Google redirects to `/api/connectors/google/callback`.
6. Oretha exchanges the code server-side, reads the Google profile, and
   stores access token, refresh token, expiry, and granted scopes as one
   AES-256-GCM-encrypted JSON bundle.
7. Later, adding YouTube to an existing Gmail connection requests the
   YouTube scope incrementally instead of forcing a brand-new account
   connection. Google's incremental-authorization guidance is in the
   web-server flow document above.
8. Access tokens are refreshed shortly before expiry. If Google does not
   return a replacement refresh token, Oretha preserves the existing one.
9. Disconnect calls Google's revocation endpoint with the refresh token
   when available, then deletes the local Google row. If Google does not
   confirm revocation, the UI says so and tells the user to remove Oretha
   from Google Account permissions too.

Removing one already-granted service is not a simple local toggle. The
honest flow is disconnect the whole Google grant, then reconnect with
only the services still wanted. The UI states this before disconnect.

## Scopes Oretha requests

Identity scopes are always requested so Oretha can label the connected
account:

```text
openid
email
profile
```

Service scopes are minimal-first:

| Service | Default scope | Optional scope, off by default |
|---|---|---|
| Gmail | `https://www.googleapis.com/auth/gmail.readonly` | `https://www.googleapis.com/auth/gmail.send` |
| Google Calendar | `https://www.googleapis.com/auth/calendar.readonly` | `https://www.googleapis.com/auth/calendar.events` |
| Google Drive | `https://www.googleapis.com/auth/drive.file` | none |
| YouTube | `https://www.googleapis.com/auth/youtube.readonly` | `https://www.googleapis.com/auth/youtube.upload` |

Drive deliberately uses `drive.file`, not blanket Drive access. That
limits Oretha to files it creates or files the user opens with Oretha.

Google's scope catalog is:
<https://developers.google.com/identity/protocols/oauth2/scopes>

Do not widen these scopes casually. Broader Gmail, Drive, Calendar, or
YouTube scopes can change Google's verification classification and user
trust cost.

## Owner setup in Google Cloud

Until these steps are done and the env vars are set, Oretha shows Google
as **Setup needed**. It does not fake a sign-in button.

1. Create or choose a Google Cloud project for Oretha.
2. Enable the APIs for the services being launched:
   - Gmail API
   - Google Calendar API
   - Google Drive API
   - YouTube Data API v3
3. Configure the OAuth consent screen:
   - app name: Oretha AI;
   - support email;
   - authorized domain: `aioretha.app`;
   - homepage: `https://aioretha.app`;
   - privacy policy URL;
   - terms URL if available;
   - accurate logo and app description.
4. Add the exact scopes listed above that Oretha will request. Do not add
   broader scopes “just in case.”
5. Create an OAuth client of type **Web application**.
6. Add this authorized redirect URI exactly:

   ```text
   https://aioretha.app/api/connectors/google/callback
   ```

   For local testing, add the exact localhost callback separately, for
   example `http://localhost:3000/api/connectors/google/callback`.
7. Put the client ID and secret in the production environment:

   ```text
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   ```

   Optional, only if the canonical origin differs:

   ```text
   GOOGLE_REDIRECT_URI=https://aioretha.app/api/connectors/google/callback
   ```

8. While the consent screen is in testing, add explicit test users.
   Testing-mode refresh tokens and user limits are not a production
   launch.
9. Verify with a real Google account:
   - connect Gmail only;
   - add YouTube later and confirm incremental consent;
   - run **Check connection**;
   - disconnect and confirm Oretha disappears from Google Account
     third-party access;
   - reconnect with a different service set.

Never put the Google client secret in chat, code, screenshots, or a
commit. It belongs only in the deployment environment / secret manager.

## YouTube quota

YouTube Data API quota is separate from OAuth permission. Connecting a
user does not create unlimited API capacity.

Current Google documentation describes the default allocation as
including 100 `search.list` calls per day, 100 `videos.insert` calls per
day, and 10,000 units per day combined for other endpoints, resetting at
midnight Pacific Time. Extra quota requires Google's quota/compliance
audit process.

Sources:

- <https://developers.google.com/youtube/data/getting-started>
- <https://developers.google.com/youtube/data/determine_quota_cost>
- <https://developers.google.com/youtube/data/guides/quota_and_compliance_audits>

Practical consequences:

- Prefer channel/video ID lookups over search.
- Cache public metadata where YouTube terms allow it.
- Do not build a launch feature that depends on high-volume search or
  uploads until quota extension is approved.
- Upload permission (`youtube.upload`) is optional and off by default.

## Google verification

Google classifies scopes as non-sensitive, sensitive, or restricted.
Gmail and Drive scopes are especially likely to trigger sensitive or
restricted review depending on the exact scope and data use. Oretha's
minimal scopes reduce the ask, but they do not guarantee approval or a
timeline.

Google's sensitive-scope verification page says review can take up to
10 days and requires narrow scopes, verified domain ownership, accurate
consent-screen information, privacy links, scope justification, and a
demo video:
<https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification>

Restricted scopes can require a much deeper review. If restricted user
data is stored or transmitted on Oretha servers, Google may require an
annual security assessment by a Google-approved third party, subject to
exceptions such as personal use, development/testing, internal use, or
domain-wide installation:
<https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification>

Cloud Console verification guidance, including brand verification,
homepage/privacy requirements, justification, and demo-video expectations:
<https://support.google.com/cloud/answer/15549135?hl=en>

Before submitting for verification, prepare:

- verified `aioretha.app` domain ownership;
- public homepage and privacy policy that accurately describe Google
  data use;
- one justification per scope, tied to a visible user feature;
- a demo video showing the full OAuth grant and each scope being used;
- data-retention and deletion behavior that matches the privacy policy;
- a test account or clear reviewer instructions if Google asks.

Do not launch Google scopes to the public while the app is unverified if
Google shows warnings or limits users. Use test users until the consent
screen status is production-ready.

## Security notes

- Client secret stays server-side.
- Tokens are encrypted at rest with AES-256-GCM, consistent with other
  connector credentials.
- Tokens, authorization codes, PKCE verifiers, and client secrets are not
  logged.
- OAuth state is random, hashed at rest, user-bound, short-lived, and
  single-use.
- PKCE is used even though this is a confidential web client.
- Health checks call lightweight identity/service endpoints; they do not
  send mail, edit calendars, modify Drive files, or upload videos.
- Disconnect revokes at Google and deletes local tokens.

## What still needs real-world verification

A real Google Cloud OAuth client and real Google account are required to
verify consent-screen wording, incremental scope behavior, refresh-token
issuance, revocation visibility in Google Account settings, YouTube
channel checks, quota consumption, and Google verification classification
for the final scope set.
