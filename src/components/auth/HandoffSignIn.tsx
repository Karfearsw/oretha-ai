"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, Loader2 } from "lucide-react";
import { AuthForm } from "@/components/auth/AuthForm";
import { PasskeySignInButton } from "@/components/passkeys/PasskeySignInButton";

/**
 * Desktop sign-in handoff, browser side.
 *
 * The desktop app opens this page in the system browser because a
 * passkey ceremony can never run inside its webview. The user signs
 * in here exactly like the normal sign-in page (passkey first,
 * password backup); instead of landing on /hub, we ask the server
 * for a one-time code and hand it back to the app through the
 * fixed oretha:// deep link, with a copy-the-code fallback for
 * when the deep link doesn't fire.
 */

type Phase =
  | { kind: "signin" }
  | { kind: "issuing" }
  | { kind: "done"; code: string; deepLink: string; expiresAt: number }
  | { kind: "expired" }
  | { kind: "error"; message: string };

export function HandoffSignIn({
  client,
  signedInName,
}: {
  client: string;
  /** Set when the browser already holds a session. */
  signedInName: string | null;
}) {
  const [phase, setPhase] = useState<Phase>({ kind: "signin" });
  const [showForms, setShowForms] = useState(!signedInName);
  const [copied, setCopied] = useState(false);
  const expiryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const issueCode = useCallback(async () => {
    setPhase({ kind: "issuing" });
    setCopied(false);
    try {
      const res = await fetch("/api/auth/handoff/issue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || typeof data.code !== "string") {
        setPhase({
          kind: "error",
          message:
            data.error ??
            "Couldn't finish signing in to the app. Try again.",
        });
        return;
      }
      const expiresAt = Date.parse(data.expiresAt);
      setPhase({
        kind: "done",
        code: data.code,
        deepLink: data.deepLink,
        expiresAt,
      });
      if (expiryTimer.current) clearTimeout(expiryTimer.current);
      expiryTimer.current = setTimeout(
        () => setPhase({ kind: "expired" }),
        Math.max(0, expiresAt - Date.now()),
      );
      // Hand the code back to the app. If the browser blocks the
      // jump (no app installed, no user gesture), the button and
      // copy fallback below cover it.
      window.location.href = data.deepLink;
    } catch {
      setPhase({
        kind: "error",
        message: "Network hiccup. Check your connection and try again.",
      });
    }
  }, [client]);

  useEffect(
    () => () => {
      if (expiryTimer.current) clearTimeout(expiryTimer.current);
    },
    [],
  );

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      // Clipboard blocked — the code stays visible and selectable.
      setCopied(false);
    }
  }

  if (phase.kind === "issuing") {
    return (
      <div
        className="glass-card flex w-full flex-col items-center gap-3 rounded-[20px] px-6 py-10 text-center"
        role="status"
      >
        <Loader2 size={26} className="animate-spin text-gold" aria-hidden />
        <p className="text-[15px] font-semibold text-cream">
          Connecting the app…
        </p>
        <p className="text-[13.5px] leading-snug text-sand">
          One moment while we finish signing you in.
        </p>
      </div>
    );
  }

  if (phase.kind === "done") {
    return (
      <div className="flex w-full flex-col gap-4">
        <div className="glass-card flex w-full flex-col items-center gap-3 rounded-[20px] px-6 py-8 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gold/15 text-gold">
            <Check size={24} aria-hidden />
          </span>
          <h2 className="font-display text-[20px] font-bold text-cream">
            You&apos;re signed in — return to Oretha
          </h2>
          <p className="max-w-[320px] text-[13.5px] leading-snug text-sand">
            We sent a one-time code to the app. If it didn&apos;t open on
            its own, tap below — or copy the code and paste it into the
            app. It works for 5 minutes and can only be used once.
          </p>
          <a
            href={phase.deepLink}
            className="flex min-h-13 w-full items-center justify-center gap-2.5 rounded-[16px] bg-gold font-display text-[16px] font-semibold text-[#171106] transition active:scale-[0.98]"
          >
            <ExternalLink size={19} aria-hidden />
            Open the Oretha app
          </a>
        </div>

        <div className="glass-card flex w-full flex-col gap-3 rounded-[20px] px-5 py-5">
          <p className="text-[13px] font-semibold text-sand">
            Or copy this code into the app
          </p>
          <p className="select-all break-all rounded-[12px] border border-white/12 bg-elevated px-3.5 py-3 font-mono text-[13px] leading-relaxed text-cream">
            {phase.code}
          </p>
          <button
            type="button"
            onClick={() => copyCode(phase.code)}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-[14px] border border-white/12 font-display text-[15px] font-semibold text-cream transition active:scale-[0.98]"
          >
            {copied ? (
              <Check size={17} aria-hidden />
            ) : (
              <Copy size={17} aria-hidden />
            )}
            {copied ? "Copied" : "Copy code"}
          </button>
        </div>
      </div>
    );
  }

  if (phase.kind === "expired" || phase.kind === "error") {
    return (
      <div className="glass-card flex w-full flex-col items-center gap-3 rounded-[20px] px-6 py-8 text-center">
        <h2 className="font-display text-[20px] font-bold text-cream">
          {phase.kind === "expired"
            ? "That code expired"
            : "That didn't finish"}
        </h2>
        <p className="max-w-[320px] text-[13.5px] leading-snug text-sand">
          {phase.kind === "expired"
            ? "Codes only live for 5 minutes, to keep your account safe. Get a fresh one and head back to the app."
            : phase.message}
        </p>
        <button
          type="button"
          onClick={issueCode}
          className="flex min-h-13 w-full items-center justify-center rounded-[16px] bg-gold font-display text-[16px] font-semibold text-[#171106] transition active:scale-[0.98]"
        >
          Get a new code
        </button>
        <button
          type="button"
          onClick={() => {
            setShowForms(true);
            setPhase({ kind: "signin" });
          }}
          className="min-h-11 px-3 text-[13.5px] font-semibold text-gold"
        >
          Sign in again instead
        </button>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-4">
      {signedInName && !showForms ? (
        <div className="glass-card flex w-full flex-col items-center gap-3 rounded-[20px] px-6 py-8 text-center">
          <p className="max-w-[320px] text-[14px] leading-snug text-sand">
            You&apos;re already signed in here as{" "}
            <span className="font-semibold text-cream">{signedInName}</span>.
            Continue to connect the app to this account.
          </p>
          <button
            type="button"
            onClick={issueCode}
            className="flex min-h-13 w-full items-center justify-center rounded-[16px] bg-gold font-display text-[16px] font-semibold text-[#171106] transition active:scale-[0.98]"
          >
            Continue to the app
          </button>
          <button
            type="button"
            onClick={() => setShowForms(true)}
            className="min-h-11 px-3 text-[13.5px] font-semibold text-gold"
          >
            Not you? Sign in with a different account
          </button>
        </div>
      ) : (
        <>
          <PasskeySignInButton onSuccess={issueCode} />
          <AuthForm mode="signin" onSuccess={issueCode} hideAccountLink />
          <p className="text-center text-[13px] leading-snug text-sand">
            New to Oretha? Create your account in the app or at
            aioretha.app, then come back here to connect it.
          </p>
        </>
      )}
    </div>
  );
}
