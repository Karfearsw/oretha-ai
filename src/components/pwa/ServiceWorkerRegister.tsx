"use client";

import { useEffect } from "react";

/**
 * Registers the conservative service worker (public/sw.js) in
 * production only, so local dev never fights a cache.
 *
 * Kill switch: visiting any page with ?sw=off unregisters the
 * worker and clears its caches — the escape hatch if the worker
 * ever misbehaves in production. See public/sw.js for the rules.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    const killSwitch = new URLSearchParams(window.location.search).has(
      "sw",
    ) && new URLSearchParams(window.location.search).get("sw") === "off";

    if (killSwitch) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .then(() =>
          "caches" in window
            ? caches
                .keys()
                .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
            : undefined,
        )
        .catch(() => {});
      return;
    }

    if (process.env.NODE_ENV !== "production") return;

    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      /* installability is an enhancement — never break the app for it */
    });
  }, []);

  return null;
}
