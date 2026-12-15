"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Share, SquarePlus, X } from "lucide-react";

/**
 * Install card for the Hub. Honest framing: this installs the web
 * app on the home screen / desktop today. The native Windows app
 * is a separate later build and stays "Coming soon" — this card
 * never claims otherwise.
 *
 * Behavior:
 *  - Chrome/Edge/Android: captures beforeinstallprompt and offers
 *    a real Install button.
 *  - iOS Safari (no install API): plain-language Share →
 *    "Add to Home Screen" instructions.
 *  - Already installed (standalone display): never shows.
 *  - Dismissal snoozes for 90 days (same localStorage pattern as
 *    the passkey nudge). Show once, never nag.
 */

const SNOOZE_MS = 90 * 24 * 60 * 60 * 1000;
const STORAGE_KEY = "oretha-install-card-dismissed";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // iOS Safari's non-standard flag
    (window.navigator as Navigator & { standalone?: boolean }).standalone ===
      true
  );
}

function isIosSafari(): boolean {
  const ua = window.navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua);
  // Exclude in-app browsers / Chrome-on-iOS, which can't Add to Home
  // Screen the same way.
  const safari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return ios && safari;
}

export function InstallCard() {
  const [mode, setMode] = useState<"prompt" | "ios" | null>(null);
  const deferred = useRef<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (isStandalone()) return;
    try {
      const dismissedAt = Number(window.localStorage.getItem(STORAGE_KEY));
      if (dismissedAt && Date.now() - dismissedAt < SNOOZE_MS) return;
    } catch {
      /* storage unavailable — still show once this session */
    }

    if (isIosSafari()) {
      setMode("ios");
      return;
    }

    function onBeforeInstall(event: Event) {
      event.preventDefault();
      deferred.current = event as BeforeInstallPromptEvent;
      setMode("prompt");
    }
    function onInstalled() {
      setMode(null);
      try {
        window.localStorage.setItem(STORAGE_KEY, String(Date.now()));
      } catch {
        /* ignore */
      }
    }
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!mode) return null;

  function dismiss() {
    setMode(null);
    try {
      window.localStorage.setItem(STORAGE_KEY, String(Date.now()));
    } catch {
      /* hidden for this session regardless */
    }
  }

  async function install() {
    const event = deferred.current;
    if (!event) return;
    await event.prompt();
    const choice = await event.userChoice.catch(() => null);
    deferred.current = null;
    // Accepted or not, don't nag again this snooze window.
    if (choice) dismiss();
    else setMode(null);
  }

  return (
    <section
      aria-label="Install Oretha on this device"
      className="glass-card relative rounded-[18px] border border-gold/25 bg-elevated p-4"
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss install suggestion"
        className="absolute right-2 top-2 flex min-h-11 min-w-11 items-center justify-center rounded-full text-sand transition hover:text-cream"
      >
        <X size={17} aria-hidden />
      </button>
      <div className="flex items-start gap-3 pr-10">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-gold/15 text-gold">
          <Download size={19} aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-[15px] font-semibold text-cream">
            Put Oretha on this device
          </p>
          {mode === "prompt" ? (
            <>
              <p className="mt-0.5 text-[12.5px] leading-snug text-sand">
                Install the web app and Oretha opens full-screen from your
                home screen or desktop — same account, no app store needed.
              </p>
              <button
                type="button"
                onClick={install}
                className="mt-3 inline-flex min-h-11 items-center rounded-full bg-gold px-4 text-[13px] font-semibold text-[#171106] transition active:scale-[0.98]"
              >
                Install Oretha
              </button>
            </>
          ) : (
            <p className="mt-0.5 text-[12.5px] leading-snug text-sand">
              Tap{" "}
              <Share
                size={13}
                aria-label="Share"
                className="inline align-[-2px] text-gold"
              />{" "}
              Share below, then{" "}
              <SquarePlus
                size={13}
                aria-hidden
                className="inline align-[-2px] text-gold"
              />{" "}
              <span className="font-semibold text-cream">
                Add to Home Screen
              </span>
              . Oretha then opens full-screen, like a regular app.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
