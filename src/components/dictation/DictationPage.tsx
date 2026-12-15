"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, Copy, Mic, MicOff, Sparkles, Trash2 } from "lucide-react";
import {
  createRecognizer,
  speechRecognitionSupported,
  type SpeechRecognitionLike,
} from "@/lib/voice";
import {
  CLEANUP_MODES,
  DEFAULT_VOCABULARY,
  formatDictation,
  type CleanupMode,
} from "@/lib/dictation";
import { Button } from "@/components/ui/Button";

const VOCAB_STORAGE_KEY = "koloqua-vocabulary";

/**
 * Koloqua — free voice dictation that formats as you talk.
 *
 * Browser speech recognition captures the words; the STACKK dictation
 * formatter (src/lib/dictation.ts) runs client-side on every update:
 * spoken commands ("new paragraph", "scratch that"), filler removal,
 * vocabulary spelling repairs. No account, no backend — the tool works
 * logged out and while the model backend is down.
 *
 * The optional AI cleanup pass (stage 3) is signed-in only and rides
 * Oretha's model plug (BYOK key first, server key fallback) via
 * /api/dictation/cleanup. When it can't run, the formatted text above
 * is already the deliverable — cleanup is polish, never a dependency.
 */
export function DictationPage({ signedIn }: { signedIn: boolean }) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [raw, setRaw] = useState("");
  const [interim, setInterim] = useState("");
  const [vocabulary, setVocabulary] = useState<string[]>(DEFAULT_VOCABULARY);
  const [vocabDraft, setVocabDraft] = useState("");
  const [mode, setMode] = useState<CleanupMode>("prompt");
  const [cleaned, setCleaned] = useState<string | null>(null);
  const [cleaning, setCleaning] = useState(false);
  const [cleanupNote, setCleanupNote] = useState<string | null>(null);
  const [copied, setCopied] = useState<"formatted" | "cleaned" | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const rawRef = useRef("");
  rawRef.current = raw;

  // Detect speech support after mount (server render has no window).
  useEffect(() => {
    setSupported(speechRecognitionSupported());
  }, []);

  // Editable dictionary persists on this device only.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(VOCAB_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as unknown;
        if (Array.isArray(parsed) && parsed.every((v) => typeof v === "string")) {
          setVocabulary(parsed);
        }
      }
    } catch {
      /* storage unavailable — defaults still work */
    }
  }, []);

  useEffect(() => {
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        /* already stopped */
      }
    };
  }, []);

  const formatted = useMemo(
    () => formatDictation(raw, vocabulary),
    [raw, vocabulary],
  );

  const saveVocabulary = (next: string[]) => {
    setVocabulary(next);
    try {
      window.localStorage.setItem(VOCAB_STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
  };

  const toggleListening = () => {
    if (listening) {
      try {
        recRef.current?.stop();
      } catch {
        /* already stopped */
      }
      setListening(false);
      setInterim("");
      return;
    }
    const rec = createRecognizer();
    if (!rec) {
      setError("Voice isn't available in this browser — type or paste instead.");
      return;
    }
    setError(null);
    recRef.current = rec;
    rec.onresult = (e) => {
      let interimText = "";
      let finalText = "";
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText += res[0].transcript;
        else interimText += res[0].transcript;
      }
      if (finalText.trim()) {
        setRaw((prev) =>
          prev.trim() ? `${prev.trim()} ${finalText.trim()}` : finalText.trim(),
        );
        setInterim("");
        setCleaned(null);
      } else {
        setInterim(interimText);
      }
    };
    rec.onerror = (e) => {
      setListening(false);
      setInterim("");
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        setError("Mic blocked — allow microphone access and try again.");
      } else if (e.error !== "aborted" && e.error !== "no-speech") {
        setError("Couldn't hear that — try again.");
      }
    };
    rec.onend = () => {
      setListening(false);
      setInterim("");
    };
    try {
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  };

  const copyText = async (text: string, which: "formatted" | "cleaned") => {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(which);
    window.setTimeout(() => setCopied(null), 2000);
  };

  const runCleanup = async () => {
    if (!formatted.trim() || cleaning) return;
    setCleaning(true);
    setCleanupNote(null);
    try {
      const res = await fetch("/api/dictation/cleanup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: formatted, mode, vocabulary }),
      });
      const data = (await res.json().catch(() => null)) as {
        text?: string;
        error?: string;
        message?: string;
      } | null;
      if (res.ok && data?.text) {
        setCleaned(data.text);
      } else if (res.status === 401 || res.status === 403) {
        setCleanupNote(
          "AI cleanup needs a signed-in Oretha account — the formatted text above is ready to copy as-is.",
        );
      } else {
        setCleanupNote(
          data?.message ??
            "AI cleanup couldn't run right now — the formatted text above is ready to copy as-is.",
        );
      }
    } catch {
      setCleanupNote(
        "AI cleanup couldn't run right now — the formatted text above is ready to copy as-is.",
      );
    } finally {
      setCleaning(false);
    }
  };

  const addVocabulary = () => {
    const term = vocabDraft.trim();
    if (!term) return;
    if (!vocabulary.some((v) => v.toLowerCase() === term.toLowerCase())) {
      saveVocabulary([...vocabulary, term]);
    }
    setVocabDraft("");
  };

  return (
    <main className="mx-auto w-full max-w-[32rem] px-4 pb-16 pt-2">
      <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">
        Free tool · No account needed
      </p>
      <h1 className="mt-2 font-display text-3xl font-bold leading-tight text-cream">
        Koloqua
      </h1>
      <p className="mt-2 text-[15px] leading-relaxed text-sand">
        Free voice dictation that formats as you talk, by Oretha. Say{" "}
        <span className="text-cream">“new paragraph”</span> or{" "}
        <span className="text-cream">“scratch that”</span> and Koloqua
        obeys — fillers dropped, names spelled your way.
      </p>

      <section
        aria-label="Dictate"
        className="glass-card mt-6 rounded-[20px] border border-cream/12 p-4"
      >
        {supported ? (
          <button
            type="button"
            onClick={toggleListening}
            aria-pressed={listening}
            className={`flex h-13 w-full items-center justify-center gap-2 rounded-[16px] font-display text-[16px] font-semibold transition active:scale-[0.98] ${
              listening
                ? "animate-pulse border border-gold/60 bg-gold/20 text-gold"
                : "bg-gradient-to-r from-gold to-violet text-canvas hover:opacity-90"
            }`}
          >
            {listening ? <MicOff size={18} /> : <Mic size={18} />}
            {listening ? "Listening… tap to stop" : "Tap and talk"}
          </button>
        ) : (
          <p className="rounded-[14px] border border-cream/12 bg-elevated p-3.5 text-[13.5px] leading-relaxed text-sand">
            Voice isn&apos;t available in this browser — type or paste a rough
            transcript below and Koloqua still formats it. For dictation, try
            Chrome or Edge.
          </p>
        )}
        {error && <p className="mt-2 text-[12.5px] text-alert">{error}</p>}
        {interim && (
          <p className="mt-3 text-[14px] italic leading-relaxed text-clay">
            {interim}
          </p>
        )}

        <label
          htmlFor="koloqua-raw"
          className="mt-4 block text-[12px] font-semibold uppercase tracking-[0.14em] text-sand"
        >
          Raw transcript
        </label>
        <textarea
          id="koloqua-raw"
          value={raw}
          onChange={(e) => {
            setRaw(e.target.value);
            setCleaned(null);
          }}
          rows={5}
          placeholder="Your words land here as you talk — or type a rough transcript to format it."
          className="mt-1.5 w-full resize-none rounded-[16px] border border-white/10 bg-elevated p-3.5 text-[15px] leading-relaxed text-cream outline-none placeholder:text-clay"
        />
        {raw.trim() && (
          <button
            type="button"
            onClick={() => {
              setRaw("");
              setCleaned(null);
              setCleanupNote(null);
            }}
            className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-sand transition hover:text-cream"
          >
            <Trash2 size={13} /> Clear
          </button>
        )}
      </section>

      <section
        aria-label="Formatted text"
        className="glass-card glass-card-gold mt-4 rounded-[20px] border border-gold/30 bg-gold/10 p-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-[16px] font-bold text-cream">
            Formatted
          </h2>
          <button
            type="button"
            onClick={() => copyText(formatted, "formatted")}
            disabled={!formatted.trim()}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-gold/40 px-3.5 text-[12.5px] font-semibold text-gold transition active:scale-95 disabled:pointer-events-none disabled:opacity-40"
          >
            {copied === "formatted" ? <Check size={14} /> : <Copy size={14} />}
            {copied === "formatted" ? "Copied" : "Copy"}
          </button>
        </div>
        <div className="mt-2 min-h-16 whitespace-pre-wrap text-[15px] leading-relaxed text-cream">
          {formatted || (
            <span className="text-clay">
              Clean text appears here — commands executed, fillers gone, your
              names spelled right.
            </span>
          )}
        </div>

        <div className="mt-4 border-t border-cream/10 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] font-semibold uppercase tracking-[0.14em] text-sand">
              AI cleanup
            </span>
            {CLEANUP_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                aria-pressed={mode === m.id}
                className={`h-8 rounded-full border px-3 text-[12px] font-semibold transition active:scale-95 ${
                  mode === m.id
                    ? "border-gold/60 bg-gold/20 text-gold"
                    : "border-white/12 bg-elevated text-sand hover:text-cream"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[12.5px] leading-relaxed text-sand">
            Optional polish pass — corrections resolved, lists and numbers
            structured, tone matched to where the text lands.{" "}
            {signedIn
              ? "Runs on your Oretha model connection."
              : "Needs a free Oretha account; formatting above works without one."}
          </p>
          {signedIn ? (
            <Button
              variant="ghost"
              size="md"
              className="mt-3"
              onClick={runCleanup}
              loading={cleaning}
              disabled={!formatted.trim()}
            >
              <Sparkles size={16} /> Clean up with AI
            </Button>
          ) : (
            <Link
              href="/signup"
              className="mt-3 inline-flex h-11 items-center gap-2 rounded-[14px] border border-white/12 px-5 font-display text-[15px] font-semibold text-cream transition hover:bg-white/5 active:scale-[0.97]"
            >
              <Sparkles size={16} /> Create a free account for AI cleanup
            </Link>
          )}
          {cleanupNote && (
            <p className="mt-2 text-[12.5px] leading-relaxed text-sand">
              {cleanupNote}
            </p>
          )}
          {cleaned && (
            <div className="mt-3 rounded-[16px] border border-cream/12 bg-elevated p-3.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[12px] font-semibold uppercase tracking-[0.14em] text-sand">
                  Cleaned up
                </span>
                <button
                  type="button"
                  onClick={() => copyText(cleaned, "cleaned")}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/12 px-3 text-[12px] font-semibold text-cream transition active:scale-95"
                >
                  {copied === "cleaned" ? (
                    <Check size={13} />
                  ) : (
                    <Copy size={13} />
                  )}
                  {copied === "cleaned" ? "Copied" : "Copy"}
                </button>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed text-cream">
                {cleaned}
              </p>
            </div>
          )}
        </div>
      </section>

      <section
        aria-label="Your dictionary"
        className="glass-card mt-4 rounded-[20px] border border-cream/12 p-4"
      >
        <h2 className="font-display text-[16px] font-bold text-cream">
          Your dictionary
        </h2>
        <p className="mt-1 text-[13px] leading-relaxed text-sand">
          Names and terms Koloqua always spells exactly this way. Saved on
          this device only.
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {vocabulary.map((term) => (
            <span
              key={term}
              className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-elevated py-1 pl-3 pr-1.5 text-[12.5px] font-medium text-cream"
            >
              {term}
              <button
                type="button"
                aria-label={`Remove ${term}`}
                onClick={() =>
                  saveVocabulary(vocabulary.filter((v) => v !== term))
                }
                className="flex h-5 w-5 items-center justify-center rounded-full text-sand transition hover:text-cream"
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            addVocabulary();
          }}
        >
          <input
            value={vocabDraft}
            onChange={(e) => setVocabDraft(e.target.value)}
            placeholder="Add a name or term, spelled your way"
            className="h-11 flex-1 rounded-[14px] border border-white/10 bg-elevated px-3.5 text-[14px] text-cream outline-none placeholder:text-clay"
          />
          <Button type="submit" variant="ghost" size="md">
            Add
          </Button>
        </form>
        <button
          type="button"
          onClick={() => saveVocabulary(DEFAULT_VOCABULARY)}
          className="mt-3 text-[12.5px] font-medium text-sand transition hover:text-cream"
        >
          Reset to the STACKK dictionary
        </button>
      </section>

      <p className="mt-6 text-center text-[12.5px] leading-relaxed text-sand">
        Formatting runs in your browser. Speech recognition is provided by
        your browser; AI cleanup, when you use it, runs on your Oretha
        connection.{" "}
        <Link href="/forge" className="font-semibold text-gold">
          Try Prompt Forge →
        </Link>
      </p>
    </main>
  );
}
