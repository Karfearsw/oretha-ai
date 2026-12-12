"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Fingerprint, X } from "lucide-react";
import {
  listPasskeys,
  passkeysSupported,
} from "@/components/passkeys/client";

/**
 * Post-sign-in nudge for users with no passkey yet. Dismissal is
 * remembered per user in localStorage (same client-preference pattern
 * as glass/theme in src/lib) and snoozed for 30 days, so it helps
 * once without nagging every visit.
 */

const SNOOZE_MS = 30 * 24 * 60 * 60 * 1000;

export function PasskeyNudge({ userId }: { userId: string | undefined }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!userId || !passkeysSupported()) return;
    try {
      const dismissedAt = Number(
        window.localStorage.getItem(`oretha-passkey-nudge:${userId}`),
      );
      if (dismissedAt && Date.now() - dismissedAt < SNOOZE_MS) return;
    } catch {
      /* storage unavailable — still show once this session */
    }
    let alive = true;
    listPasskeys()
      .then((rows) => {
        if (alive && rows.length === 0) setVisible(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [userId]);

  if (!visible) return null;

  function dismiss() {
    setVisible(false);
    try {
      window.localStorage.setItem(
        `oretha-passkey-nudge:${userId}`,
        String(Date.now()),
      );
    } catch {
      /* storage unavailable — hidden for this session regardless */
    }
  }

  return (
    <section
      aria-label="Add a passkey"
      className="glass-card-gold relative rounded-[18px] border border-gold/25 bg-elevated p-4"
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss passkey suggestion"
        className="absolute right-2 top-2 flex min-h-11 min-w-11 items-center justify-center rounded-full text-sand transition hover:text-cream"
      >
        <X size={17} aria-hidden />
      </button>
      <div className="flex items-start gap-3 pr-10">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-gold/15 text-gold">
          <Fingerprint size={19} aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-[15px] font-semibold text-cream">
            Sign in with your face next time
          </p>
          <p className="mt-0.5 text-[12.5px] leading-snug text-sand">
            Add a passkey and skip the password — Face ID, fingerprint, or
            your screen lock. Takes about ten seconds.
          </p>
          <Link
            href="/profile#security-passkeys"
            className="mt-3 inline-flex min-h-11 items-center rounded-full bg-gold px-4 text-[13px] font-semibold text-[#171106] transition active:scale-[0.98]"
          >
            Add a passkey
          </Link>
        </div>
      </div>
    </section>
  );
}
