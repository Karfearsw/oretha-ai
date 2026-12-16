"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, Copy, Languages, Mic, MicOff, Sparkles, Trash2 } from "lucide-react";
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
import { KOLOQUA_LANGUAGES } from "@/lib/koloquaRecorder";
import {
  useWhisperRecorder,
  whisperRecorderSupported,
} from "@/components/dictation/useWhisperRecorder";
import { Button } from "@/components/ui/Button";

const VOCAB_STORAGE_KEY = "koloqua-vocabulary";

/**
 * Koloqua — voice dictation that formats as you talk.
 *
 * Signed in: the browser records real audio and Whisper
 * large-v3-turbo transcribes it server-side, vocabulary-biased at
 * decode (stage 1). The deterministic formatter (stage 2) and the
 * optional AI cleanup (stage 3) run as before. Signed out: the
 * browser recognizer is the fallback and is labeled honestly as
 * lower accuracy — it was the bottleneck the owner called out.
 */
export function DictationPage({ signedIn }: { signedIn: boolean }) {
  const [browserSupported, setBrowserSupported] = useState(false);
  const [recorderSupported, setRecorderSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [raw, setRaw] = useState("");
  const [interim, setInterim] = useState("");
  const [vocabulary, setVocabulary] = useState<string[]>(DEFAULT_VOCABULARY);
  const [vocabDraft, setVocabDraft] = useState("");
  const [vocabSynced, setVocabSynced] = useState(false);
  const [mode, setMode] = useState<CleanupMode>("prompt");
  const [cleaned, setCleaned] = useState<string | null>(null);
  const [cleaning, setCleaning] = useState(false);
  const [cleanupNote, setCleanupNote] = useState<string | null>(null);
  const [autoCleanup, setAutoCleanup] = useState(false);
  const [language, setLanguage] = useState("");
  const [translate, setTranslate] = useState(false);
  const [translated, setTranslated] = useState<string | null>(null);
  const [engineNote, setEngineNote] = useState<string | null>(null);
  const [copied, setCopied] = useState<"formatted" | "cleaned" | "translated" | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const whisper = useWhisperRecorder();
  const useWhisper = signedIn && recorderSupported;

  useEffect(() => {
    setBrowserSupported(speechRecognitionSupported());
    setRecorderSupported(whisperRecorderSupported());
  }, []);

  // Dictionary: server copy wins when signed in; device copy otherwise.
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
    if (signedIn) {
      fetch("/api/koloqua/dictionary")
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { vocabulary?: string[]; synced?: boolean } | null) => {
          if (data?.vocabulary?.length) {
            setVocabulary(data.vocabulary);
            setVocabSynced(Boolean(data.synced));
          }
        })
        .catch(() => {});
    }
  }, [signedIn]);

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
    if (signedIn) {
      fetch("/api/koloqua/dictionary", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ vocabulary: next }),
      })
        .then((r) => setVocabSynced(r.ok))
        .catch(() => setVocabSynced(false));
    }
  };

  const runCleanup = async (text: string) => {
    if (!text.trim() || cleaning) return;
    setCleaning(true);
    setCleanupNote(null);
    try {
      const res = await fetch("/api/dictation/cleanup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text, mode, vocabulary }),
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
          "AI cleanup needs a signed-in Oretha account — the formatted text is ready to copy as-is.",
        );
      } else {
        setCleanupNote(
          data?.message ??
            "AI cleanup couldn't run right now — the formatted text is ready to copy as-is.",
        );
      }
    } catch {
      setCleanupNote(
        "AI cleanup couldn't run right now — the formatted text is ready to copy as-is.",
      );
    } finally {
      setCleaning(false);
    }
  };

  const toggleWhisper = async () => {
    setError(null);
    if (whisper.recording) {
      const result = await whisper.stopAndTranscribe({
        language: language || undefined,
        vocabulary,
        translate,
      });
      if (result) {
        const nextRaw = raw.trim()
          ? `${raw.trim()} ${result.text}`
          : result.text;
        setRaw(nextRaw);
        setCleaned(null);
        setTranslated(result.translatedText);
        const minsLeft = Math.max(
          0,
          Math.round((result.usage.capSeconds - result.usage.secondsUsedToday) / 60),
        );
        setEngineNote(
          result.source === "byok"
            ? `Transcribed on your own ${result.provider} key — unmetered.`
            : `Transcribed with Whisper. About ${minsLeft} Koloqua minutes left today on your ${result.usage.plan} plan.`,
        );
        if (result.translateNote) setCleanupNote(result.translateNote);
        if (autoCleanup && signedIn) {
          void runCleanup(formatDictation(nextRaw, vocabulary));
        }
      }
      return;
    }
    await whisper.start();
  };

  const toggleBrowserListening = () => {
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

  const copyText = async (
    text: string,
    which: "formatted" | "cleaned" | "translated",
  ) => {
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

  const addVocabulary = () => {
    const term = vocabDraft.trim();
    if (!term) return;
    if (!vocabulary.some((v) => v.toLowerCase() === term.toLowerCase())) {
      saveVocabulary([...vocabulary, term]);
    }
    setVocabDraft("");
  };

  const elapsedLabel = `${Math.floor(whisper.elapsed / 60)}:${String(
    Math.floor(whisper.elapsed % 60),
  ).padStart(2, "0")}`;

  return (
    <main className="mx-auto w-full max-w-[56rem] px-4 pb-16 pt-2">
      <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">
        Free tool · Whisper accuracy signed in
      </p>
      <h1 className="mt-2 font-display text-3xl font-bold leading-tight text-cream">
        Koloqua
      </h1>
      <p className="mt-2 max-w-[32rem] text-[15px] leading-relaxed text-sand">
        Voice dictation that formats as you talk, by Oretha. Say{" "}
        <span className="text-cream">“new paragraph”</span> or{" "}
        <span className="text-cream">“scratch that”</span> and Koloqua
        obeys — fillers dropped, names spelled your way.
      </p>

      <section
        aria-label="Dictate"
        className="glass-card mt-6 rounded-[20px] border border-cream/12 p-4"
      >
        {useWhisper ? (
          <>
            <button
              type="button"
              onClick={toggleWhisper}
              disabled={whisper.busy}
              aria-pressed={whisper.recording}
              className={`flex h-13 min-h-11 w-full items-center justify-center gap-2 rounded-[16px] font-display text-[16px] font-semibold transition active:scale-[0.98] disabled:opacity-60 ${
                whisper.recording
                  ? "animate-pulse border border-gold/60 bg-gold/20 text-gold"
                  : "bg-gradient-to-r from-gold to-violet text-canvas hover:opacity-90"
              }`}
            >
              {whisper.recording ? <MicOff size={18} /> : <Mic size={18} />}
              {whisper.recording
                ? `Recording ${elapsedLabel} — tap to transcribe`
                : whisper.state === "uploading"
                  ? `Uploading… ${whisper.uploadPct ?? 0}%`
                  : whisper.state === "transcribing"
                    ? "Transcribing with Whisper…"
                    : "Tap and talk — Whisper accuracy"}
            </button>
            {whisper.recording && (
              <div
                aria-hidden
                className="mt-3 h-2 overflow-hidden rounded-full bg-elevated"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-gold to-violet transition-[width] duration-100"
                  style={{ width: `${Math.round(whisper.level * 100)}%` }}
                />
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-[12.5px] font-medium text-sand">
                <Languages size={14} />
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  aria-label="Spoken language"
                  className="h-11 rounded-[12px] border border-white/10 bg-elevated px-2.5 text-[13px] text-cream outline-none"
                >
                  {KOLOQUA_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => setTranslate((v) => !v)}
                aria-pressed={translate}
                className={`h-11 rounded-full border px-3.5 text-[12.5px] font-semibold transition active:scale-95 ${
                  translate
                    ? "border-gold/60 bg-gold/20 text-gold"
                    : "border-white/12 bg-elevated text-sand hover:text-cream"
                }`}
              >
                Translate to English
              </button>
              <button
                type="button"
                onClick={() => setAutoCleanup((v) => !v)}
                aria-pressed={autoCleanup}
                className={`h-11 rounded-full border px-3.5 text-[12.5px] font-semibold transition active:scale-95 ${
                  autoCleanup
                    ? "border-gold/60 bg-gold/20 text-gold"
                    : "border-white/12 bg-elevated text-sand hover:text-cream"
                }`}
              >
                AI cleanup after
              </button>
            </div>
          </>
        ) : browserSupported ? (
          <>
            <button
              type="button"
              onClick={toggleBrowserListening}
              aria-pressed={listening}
              className={`flex h-13 min-h-11 w-full items-center justify-center gap-2 rounded-[16px] font-display text-[16px] font-semibold transition active:scale-[0.98] ${
                listening
                  ? "animate-pulse border border-gold/60 bg-gold/20 text-gold"
                  : "bg-gradient-to-r from-gold to-violet text-canvas hover:opacity-90"
              }`}
            >
              {listening ? <MicOff size={18} /> : <Mic size={18} />}
              {listening ? "Listening… tap to stop" : "Tap and talk"}
            </button>
            <p className="mt-2 text-[12.5px] leading-relaxed text-sand">
              {signedIn
                ? "Recording isn't available in this browser, so this uses the browser recognizer — lower accuracy."
                : "This uses your browser's recognizer — lower accuracy. Sign in for Whisper transcription, which hears names and accents far better."}
            </p>
          </>
        ) : (
          <p className="rounded-[14px] border border-cream/12 bg-elevated p-3.5 text-[13.5px] leading-relaxed text-sand">
            Voice isn&apos;t available in this browser — type or paste a rough
            transcript below and Koloqua still formats it.
          </p>
        )}
        {(error || whisper.error) && (
          <p className="mt-2 text-[12.5px] text-alert">{error ?? whisper.error}</p>
        )}
        {engineNote && (
          <p className="mt-2 text-[12.5px] leading-relaxed text-sand">{engineNote}</p>
        )}
        {interim && (
          <p className="mt-3 text-[14px] italic leading-relaxed text-clay">
            {interim}
          </p>
        )}

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor="koloqua-raw"
              className="block text-[12px] font-semibold uppercase tracking-[0.14em] text-sand"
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
              rows={7}
              placeholder="Your words land here — or type a rough transcript to format it."
              className="mt-1.5 w-full resize-none rounded-[16px] border border-white/10 bg-elevated p-3.5 text-[15px] leading-relaxed text-cream outline-none placeholder:text-clay"
            />
            {raw.trim() && (
              <button
                type="button"
                onClick={() => {
                  setRaw("");
                  setCleaned(null);
                  setTranslated(null);
                  setCleanupNote(null);
                  setEngineNote(null);
                }}
                className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-[12.5px] font-medium text-sand transition hover:text-cream"
              >
                <Trash2 size={13} /> Clear
              </button>
            )}
          </div>

          <div
            aria-label="Formatted text"
            className="rounded-[16px] border border-gold/30 bg-gold/10 p-3.5"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-[16px] font-bold text-cream">
                Formatted
              </h2>
              <button
                type="button"
                onClick={() => copyText(formatted, "formatted")}
                disabled={!formatted.trim()}
                className="inline-flex h-11 items-center gap-1.5 rounded-full border border-gold/40 px-3.5 text-[12.5px] font-semibold text-gold transition active:scale-95 disabled:pointer-events-none disabled:opacity-40"
              >
                {copied === "formatted" ? <Check size={14} /> : <Copy size={14} />}
                {copied === "formatted" ? "Copied" : "Copy"}
              </button>
            </div>
            <div className="mt-2 min-h-16 whitespace-pre-wrap text-[15px] leading-relaxed text-cream">
              {formatted || (
                <span className="text-clay">
                  Clean text appears here — commands executed, fillers gone,
                  your names spelled right.
                </span>
              )}
            </div>
            {translated && (
              <div className="mt-3 border-t border-cream/10 pt-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[12px] font-semibold uppercase tracking-[0.14em] text-sand">
                    English translation
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(translated, "translated")}
                    className="inline-flex h-11 items-center gap-1.5 rounded-full border border-white/12 px-3 text-[12px] font-semibold text-cream transition active:scale-95"
                  >
                    {copied === "translated" ? <Check size={13} /> : <Copy size={13} />}
                    {copied === "translated" ? "Copied" : "Copy"}
                  </button>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed text-cream">
                  {translated}
                </p>
              </div>
            )}
          </div>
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
                className={`h-11 rounded-full border px-3.5 text-[12.5px] font-semibold transition active:scale-95 ${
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
              onClick={() => void runCleanup(formatted)}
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
              <Sparkles size={16} /> Create a free account for Whisper + AI cleanup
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
                  className="inline-flex h-11 items-center gap-1.5 rounded-full border border-white/12 px-3 text-[12px] font-semibold text-cream transition active:scale-95"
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
          Names and terms Koloqua hears and spells exactly this way — Whisper
          is biased toward them before it transcribes.{" "}
          {signedIn
            ? vocabSynced
              ? "Synced to your Oretha account."
              : "Saved on this device; syncing to your account when you edit."
            : "Saved on this device only — sign in to sync it."}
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
                className="flex h-6 w-6 items-center justify-center rounded-full text-sand transition hover:text-cream"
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
          className="mt-3 min-h-11 text-[12.5px] font-medium text-sand transition hover:text-cream"
        >
          Reset to the STACKK dictionary
        </button>
      </section>

      <p className="mt-6 text-center text-[12.5px] leading-relaxed text-sand">
        Signed in, your recording is transcribed by Whisper and never stored.
        Formatting runs in your browser; AI cleanup runs on your Oretha
        connection.{" "}
        <Link href="/forge" className="font-semibold text-gold">
          Try Prompt Forge →
        </Link>
      </p>
    </main>
  );
}
