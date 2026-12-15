/*
 * Oretha service worker — deliberately conservative and auth-safe.
 *
 * Rules (do not loosen without a security review):
 *  - NEVER cache /api responses, authenticated pages, or anything
 *    that sets cookies. Private data is never stored by this worker.
 *  - Navigations are network-first; the only fallback is a static
 *    offline page when the network itself fails. A stale app shell
 *    or auth loop is worse than no service worker at all.
 *  - Cache-first ONLY for immutable static assets (/_next/static,
 *    icons, splash images). Those URLs are content-hashed or
 *    versioned (?v=), so cache-first cannot serve stale code.
 *  - Everything else goes straight to the network, untouched.
 *
 * Kill switch: if this worker ever misbehaves in production, ship a
 * sw.js that calls self.registration.unregister() and clears caches,
 * or point users to any page with ?sw=off (handled in
 * ServiceWorkerRegister.tsx, which unregisters and clears caches).
 * /sw.js is served with Cache-Control: no-cache (next.config.ts),
 * so a fixed worker reaches browsers on their next visit.
 *
 * Bump VERSION whenever the precache list or caching rules change;
 * old caches are deleted on activate.
 */

const VERSION = "v1";
const STATIC_CACHE = `oretha-static-${VERSION}`;
const OFFLINE_URL = "/offline.html";

const PRECACHE = [
  OFFLINE_URL,
  "/icons/icon-192.png?v=2",
  "/icons/icon-512.png?v=2",
  "/icons/oretha-icon-192.png?v=2",
  "/icons/oretha-icon-512.png?v=2",
  "/icons/apple-touch-icon.png?v=2",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isCacheableStatic(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/splash/")
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Only GET, only same-origin. Everything else: browser default.
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // API and auth: never intercepted, never cached.
  if (url.pathname.startsWith("/api/")) return;

  // Page navigations: network-first, offline page only if the
  // network fails. The HTML itself is never cached, so users can
  // never be stuck on a stale shell or a signed-out snapshot.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(STATIC_CACHE);
        const offline = await cache.match(OFFLINE_URL);
        return (
          offline ||
          new Response("You are offline.", {
            status: 503,
            headers: { "Content-Type": "text/plain" },
          })
        );
      }),
    );
    return;
  }

  // Immutable static assets: cache-first, fill cache on first fetch.
  if (isCacheableStatic(url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          // Only store clean, cookie-free 200s.
          if (
            response.ok &&
            response.status === 200 &&
            !response.headers.has("Set-Cookie")
          ) {
            const copy = response.clone();
            caches
              .open(STATIC_CACHE)
              .then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
  }

  // All other requests (RSC payloads, images, data): network only.
});
