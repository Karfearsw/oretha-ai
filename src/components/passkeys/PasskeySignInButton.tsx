"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Fingerprint, Loader2 } from "lucide-react";
import {
  passkeyErrorMessage,
  passkeysSupported,
  signInWithPasskey,
} from "@/components/passkeys/client";

/**
 * Primary sign-in: gold passkey button above email/password.
 * Face ID, fingerprint, or screen lock — no password to type or steal.
 */
export function PasskeySignInButton({
  onSuccess,
}: {
  /**
   * Additive hook for flows that continue in place after sign-in
   * (desktop handoff) instead of navigating to /hub. The session
   * cookie is already set when this fires.
   */
  onSuccess?: () => void;
} = {}) {
  const router = useRouter();
  const [supported, setSupported] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSupported(passkeysSupported());
  }, []);

  async function onClick() {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await signInWithPasskey();
      if (onSuccess) {
        onSuccess();
        return;
      }
      router.replace("/hub");
      router.refresh();
    } catch (err) {
      setError(passkeyErrorMessage(err, "signin"));
      setBusy(false);
    }
  }

  return (
    <div className="flex w-full flex-col gap-3">
      <button
        type="button"
        onClick={onClick}
        disabled={busy || supported === false}
        className="flex min-h-13 w-full items-center justify-center gap-2.5 rounded-[16px] bg-gold font-display text-[16px] font-semibold text-[#171106] transition active:scale-[0.98] disabled:opacity-50"
      >
        {busy ? (
          <Loader2 size={19} className="animate-spin" aria-hidden />
        ) : (
          <Fingerprint size={19} aria-hidden />
        )}
        {busy ? "Waiting for your device…" : "Sign in with a passkey"}
      </button>
      <p className="text-center text-[12.5px] leading-snug text-sand">
        {supported === false
          ? "This device or browser can't use passkeys — your password below still works."
          : "Face ID, fingerprint, or your screen lock. Nothing to type, nothing to steal."}
      </p>
      {error && (
        <p
          role="alert"
          className="rounded-[12px] border border-alert/30 bg-alert/10 px-3.5 py-2.5 text-[13px] leading-snug text-alert"
        >
          {error}
        </p>
      )}
      <div className="flex items-center gap-3" aria-hidden>
        <span className="h-px flex-1 bg-white/10" />
        <span className="text-[11.5px] font-medium uppercase tracking-wide text-sand">
          or use email
        </span>
        <span className="h-px flex-1 bg-white/10" />
      </div>
    </div>
  );
}
