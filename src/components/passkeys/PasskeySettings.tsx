"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  Fingerprint,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import {
  addPasskey,
  guessDeviceName,
  listPasskeys,
  passkeyErrorMessage,
  passkeysSupported,
  removePasskey,
  type PasskeyRow,
} from "@/components/passkeys/client";

type AddStep = "explain" | "waiting" | "done" | "error";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * Settings → Security & passkeys. List, add (explainer → device
 * confirmation → done), and remove with confirmation. Plain language
 * throughout; the password always remains a working backup.
 */
export function PasskeySettings() {
  const [rows, setRows] = useState<PasskeyRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [supported, setSupported] = useState<boolean | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [addStep, setAddStep] = useState<AddStep>("explain");
  const [addName, setAddName] = useState("");
  const [addError, setAddError] = useState<string | null>(null);

  const [removeTarget, setRemoveTarget] = useState<PasskeyRow | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const sectionRef = useRef<HTMLElement>(null);

  const refresh = useCallback(async () => {
    try {
      setRows(await listPasskeys());
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof Error && err.message
          ? err.message
          : "Couldn't load your passkeys. Pull to retry in a moment.",
      );
    }
  }, []);

  useEffect(() => {
    setSupported(passkeysSupported());
    refresh();
    // Arriving from the Hub nudge (/profile#security-passkeys).
    if (window.location.hash === "#security-passkeys") {
      sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [refresh]);

  function openAdd() {
    setAddName(guessDeviceName());
    setAddStep("explain");
    setAddError(null);
    setAddOpen(true);
  }

  async function confirmAdd() {
    setAddStep("waiting");
    setAddError(null);
    try {
      await addPasskey(addName.trim() || guessDeviceName());
      await refresh();
      setAddStep("done");
    } catch (err) {
      setAddError(passkeyErrorMessage(err, "add"));
      setAddStep("error");
    }
  }

  async function confirmRemove() {
    if (!removeTarget || removing) return;
    setRemoving(true);
    setRemoveError(null);
    try {
      await removePasskey(removeTarget.id);
      setRemoveTarget(null);
      await refresh();
    } catch (err) {
      setRemoveError(
        err instanceof Error ? err.message : "Couldn't remove that passkey.",
      );
    } finally {
      setRemoving(false);
    }
  }

  return (
    <section
      ref={sectionRef}
      id="security-passkeys"
      aria-label="Security and passkeys"
      className="flex scroll-mt-6 flex-col gap-2.5"
    >
      <h2 className="flex items-center gap-2 font-display text-[16px] font-bold text-cream">
        <ShieldCheck size={16} className="text-gold" aria-hidden />
        Security &amp; passkeys
      </h2>
      <p className="-mt-1 text-[12.5px] leading-snug text-sand">
        Sign in with Face ID, your fingerprint, or your screen lock — no
        password to type, and nothing for anyone to steal. Your password
        keeps working as a backup.
      </p>

      {supported === false && (
        <p className="rounded-[12px] border border-white/10 bg-elevated px-3.5 py-2.5 text-[13px] leading-snug text-sand">
          This device or browser can&apos;t use passkeys. Try Oretha on your
          phone or a recent browser to add one — your password still works
          here.
        </p>
      )}

      {loadError && (
        <p
          role="alert"
          className="rounded-[12px] border border-alert/30 bg-alert/10 px-3.5 py-2.5 text-[13px] text-alert"
        >
          {loadError}
        </p>
      )}

      {rows === null && !loadError && (
        <div className="flex items-center gap-2.5 rounded-[16px] border border-white/8 bg-elevated p-4 text-[13px] text-sand">
          <Loader2 size={16} className="animate-spin" aria-hidden />
          Loading your passkeys…
        </div>
      )}

      {rows !== null && rows.length === 0 && (
        <div className="glass-card rounded-[18px] border border-dashed border-white/12 bg-elevated p-4 text-center">
          <Fingerprint size={26} className="mx-auto text-gold" aria-hidden />
          <p className="mt-2 text-[14.5px] font-semibold text-cream">
            No passkeys yet
          </p>
          <p className="mx-auto mt-1 max-w-[300px] text-[12.5px] leading-snug text-sand">
            Add one and next time you sign in, your face or fingerprint does
            the work.
          </p>
        </div>
      )}

      {rows?.map((row) => (
        <div
          key={row.id}
          className="glass-card flex items-center gap-3 rounded-[16px] border border-white/8 bg-elevated p-4"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-gold/15 text-gold">
            <Fingerprint size={18} aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14.5px] font-semibold text-cream">
              {row.name}
            </span>
            <span className="block text-[12px] leading-snug text-sand">
              Added {formatDate(row.createdAt)} ·{" "}
              {row.lastUsedAt
                ? `Last used ${formatDate(row.lastUsedAt)}`
                : "Not used yet"}
              {row.backedUp ? " · Synced across your devices" : ""}
            </span>
          </span>
          <button
            type="button"
            onClick={() => {
              setRemoveError(null);
              setRemoveTarget(row);
            }}
            aria-label={`Remove passkey ${row.name}`}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-[12px] text-alert transition hover:bg-alert/10 active:scale-[0.97]"
          >
            <Trash2 size={18} aria-hidden />
          </button>
        </div>
      ))}

      <button
        type="button"
        onClick={openAdd}
        disabled={supported === false}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-gold font-display text-[15px] font-semibold text-[#171106] transition active:scale-[0.98] disabled:opacity-50"
      >
        <Plus size={18} aria-hidden />
        Add a passkey
      </button>

      {/* Add flow: explainer → device confirmation → done */}
      <Sheet
        open={addOpen}
        onClose={() => addStep !== "waiting" && setAddOpen(false)}
        title="Add a passkey"
      >
        <div className="flex flex-col gap-4 pb-6">
          {addStep === "explain" && (
            <>
              <p className="text-[14px] leading-relaxed text-sand">
                A passkey lets this device sign you in with Face ID, your
                fingerprint, or your screen lock. It lives on your device —
                Oretha never sees it, and there&apos;s no password for
                anyone to guess or steal.
              </p>
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-sand">
                  Name this passkey
                </span>
                <input
                  value={addName}
                  onChange={(e) => setAddName(e.target.value)}
                  maxLength={60}
                  className="glass-field h-12 w-full rounded-[14px] border border-white/12 bg-elevated px-4 text-[15px] text-cream outline-none placeholder:text-sand focus:border-gold/50"
                  placeholder="This device"
                />
              </label>
              <button
                type="button"
                onClick={confirmAdd}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-gold font-display text-[15px] font-semibold text-[#171106] transition active:scale-[0.98]"
              >
                <Fingerprint size={18} aria-hidden />
                Continue
              </button>
              <p className="text-center text-[12px] leading-snug text-sand">
                Your device will ask you to confirm. Your password keeps
                working either way.
              </p>
            </>
          )}

          {addStep === "waiting" && (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <Loader2 size={30} className="animate-spin text-gold" aria-hidden />
              <p className="text-[15px] font-semibold text-cream">
                Waiting for your device…
              </p>
              <p className="max-w-[280px] text-[13px] leading-snug text-sand">
                Confirm with Face ID, your fingerprint, or your screen lock.
              </p>
            </div>
          )}

          {addStep === "done" && (
            <div className="flex flex-col items-center gap-3 py-4 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gold/15 text-gold">
                <Check size={28} aria-hidden />
              </span>
              <p className="font-display text-[19px] font-bold text-cream">
                Passkey added
              </p>
              <p className="max-w-[300px] text-[13.5px] leading-snug text-sand">
                Next time you sign in, tap &ldquo;Sign in with a
                passkey&rdquo; and let your device do the rest.
              </p>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="mt-1 flex min-h-12 w-full items-center justify-center rounded-[16px] bg-gold font-display text-[15px] font-semibold text-[#171106] transition active:scale-[0.98]"
              >
                Done
              </button>
            </div>
          )}

          {addStep === "error" && (
            <>
              <p
                role="alert"
                className="rounded-[12px] border border-alert/30 bg-alert/10 px-3.5 py-2.5 text-[13.5px] leading-snug text-alert"
              >
                {addError}
              </p>
              <button
                type="button"
                onClick={() => setAddStep("explain")}
                className="flex min-h-12 w-full items-center justify-center rounded-[16px] bg-gold font-display text-[15px] font-semibold text-[#171106] transition active:scale-[0.98]"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="flex min-h-11 w-full items-center justify-center rounded-[16px] text-[14px] font-semibold text-sand transition active:scale-[0.98]"
              >
                Not now
              </button>
            </>
          )}
        </div>
      </Sheet>

      {/* Remove confirmation */}
      <Sheet
        open={removeTarget !== null}
        onClose={() => !removing && setRemoveTarget(null)}
        title="Remove this passkey?"
      >
        <div className="flex flex-col gap-4 pb-6">
          <p className="text-[14px] leading-relaxed text-sand">
            <span className="font-semibold text-cream">
              {removeTarget?.name}
            </span>{" "}
            will no longer sign you in. You can add a passkey again anytime,
            and your password keeps working.
          </p>
          {removeError && (
            <p
              role="alert"
              className="rounded-[12px] border border-alert/30 bg-alert/10 px-3.5 py-2.5 text-[13.5px] text-alert"
            >
              {removeError}
            </p>
          )}
          <button
            type="button"
            onClick={confirmRemove}
            disabled={removing}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-alert font-display text-[15px] font-semibold text-[#2a0a0a] transition active:scale-[0.98] disabled:opacity-50"
          >
            {removing ? (
              <Loader2 size={18} className="animate-spin" aria-hidden />
            ) : (
              <Trash2 size={18} aria-hidden />
            )}
            {removing ? "Removing…" : "Remove passkey"}
          </button>
          <button
            type="button"
            onClick={() => setRemoveTarget(null)}
            disabled={removing}
            className="flex min-h-11 w-full items-center justify-center rounded-[16px] text-[14px] font-semibold text-sand transition active:scale-[0.98] disabled:opacity-50"
          >
            Keep it
          </button>
        </div>
      </Sheet>
    </section>
  );
}
