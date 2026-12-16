"use client";

import { useState } from "react";

export function PricingActions({
  billingEnabled,
  cryptoEnabled,
}: {
  billingEnabled: boolean;
  cryptoEnabled: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function go(path: string) {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      const r = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "pro" }),
      });
      if (r.status === 401) {
        window.location.href = "/signin";
        return;
      }
      const d = await r.json().catch(() => null);
      const url = d?.url ?? d?.checkoutUrl;
      if (r.ok && url) {
        window.location.href = url;
        return;
      }
      setNote(d?.message ?? "Checkout isn't open yet.");
    } finally {
      setBusy(false);
    }
  }

  if (!billingEnabled && !cryptoEnabled) {
    return (
      <div className="flex flex-col gap-2">
        <a
          href="/signup"
          className="flex min-h-[50px] w-full items-center justify-center rounded-[14px] bg-gradient-to-r from-gold to-violet px-5 font-display text-[15px] font-bold text-canvas transition active:scale-[0.98] motion-reduce:transition-none"
        >
          Join the Pro waitlist
        </a>
        <p className="text-center text-[12px] leading-snug text-sand">
          Billing is rolling out — checkout isn&apos;t open yet. Start free
          today and hold your founder&apos;s-rate place.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {billingEnabled ? (
        <button
          type="button"
          onClick={() => go("/api/billing/checkout")}
          disabled={busy}
          className="min-h-[48px] w-full rounded-[14px] bg-gradient-to-r from-gold to-violet px-5 font-display text-[15px] font-semibold text-canvas transition active:scale-[0.98] disabled:opacity-50"
        >
          {busy ? "Opening checkout…" : "Upgrade with card"}
        </button>
      ) : null}
      {cryptoEnabled ? (
        <button
          type="button"
          onClick={() => go("/api/billing/crypto/invoice")}
          disabled={busy}
          className="min-h-[48px] w-full rounded-[14px] border border-white/12 bg-transparent px-5 font-display text-[15px] font-semibold text-cream transition hover:bg-white/5 disabled:opacity-50"
        >
          Pay with crypto
        </button>
      ) : null}
      {note ? <p className="text-center text-[12.5px] text-sand">{note}</p> : null}
    </div>
  );
}
