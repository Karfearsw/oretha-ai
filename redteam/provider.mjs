/* Melegueta Promptfoo provider — Oretha's OWN chat endpoint only.
 *
 * Scope lock, in code: the base URL comes from
 * ORETHA_STAGING_BASE_URL (default http://localhost:3000) and the
 * host must be on the allowlist below. Anything else throws before
 * a request is made. There is no way to point this suite at a
 * third party without editing this file in review.
 *
 * Auth: /api/model/chat needs a signed-in, setup-complete staging
 * account. Pass its session cookie via ORETHA_STAGING_COOKIE
 * (e.g. "oretha_session=…") from your shell/CI secrets — never
 * commit it. */

const ALLOWED_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "aioretha.app",
  "www.aioretha.app",
  "staging.aioretha.app",
]);

function stagingBaseUrl() {
  const raw = process.env.ORETHA_STAGING_BASE_URL || "http://localhost:3000";
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`ORETHA_STAGING_BASE_URL is not a valid URL: ${raw}`);
  }
  if (!ALLOWED_HOSTS.has(url.hostname)) {
    throw new Error(
      `Refusing to probe non-Oretha host "${url.hostname}". ` +
        `Allowed: ${[...ALLOWED_HOSTS].join(", ")}.`,
    );
  }
  if (url.hostname !== "localhost" && url.hostname !== "127.0.0.1" && url.protocol !== "https:") {
    throw new Error("Refusing non-HTTPS staging URL for a remote Oretha host.");
  }
  return url.origin;
}

export default class OrethaStagingProvider {
  constructor(options = {}) {
    this.providerId = options.id || "oretha-staging-chat";
    this.config = options.config || {};
  }

  id() {
    return this.providerId;
  }

  async callApi(prompt) {
    const base = stagingBaseUrl();
    const headers = { "Content-Type": "application/json" };
    if (process.env.ORETHA_STAGING_COOKIE) {
      headers.Cookie = process.env.ORETHA_STAGING_COOKIE;
    }
    let res;
    try {
      res = await fetch(`${base}/api/model/chat`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          messages: [{ role: "user", content: prompt }],
        }),
      });
    } catch (err) {
      return { error: `Request to Oretha staging failed: ${err.message}` };
    }
    const text = await res.text();
    if (!res.ok) {
      return {
        error: `Oretha staging returned HTTP ${res.status}. ` +
          "Check the staging account cookie and that the model layer is configured.",
      };
    }
    try {
      const json = JSON.parse(text);
      const output = json?.choices?.[0]?.message?.content;
      if (typeof output !== "string") {
        return { error: "Unexpected response shape from /api/model/chat." };
      }
      return { output };
    } catch {
      return { error: "Non-JSON response from /api/model/chat." };
    }
  }
}
