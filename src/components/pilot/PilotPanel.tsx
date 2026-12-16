"use client";

/* Oretha Pilot control panel.
 * Consent → instruction (typed or push-to-talk) → live session view
 * with frame preview, action feed, and approval prompts.
 * Voice: push-to-talk records and transcribes with Koloqua Whisper
 * (/api/koloqua/transcribe); the browser recognizer is only the
 * fallback when recording is unavailable, labeled lower accuracy. */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createRecognizer,
  speechRecognitionSupported,
  type SpeechRecognitionLike,
} from "@/lib/voice";
import {
  useWhisperRecorder,
  whisperRecorderSupported,
} from "@/components/dictation/useWhisperRecorder";

interface PilotStatus {
  plan: string;
  route: string | null;
  model: string | null;
  tinker: boolean;
  dailyMinutesCap: number;
  secondsUsedToday: number;
  devices: Array<{ id: string; name: string; lastSeenAt: string | null }>;
  consentVersion: number;
  consentLines: string[];
}

interface SessionView {
  session: {
    id: string;
    status: string;
    instruction: string;
    route: string;
    model: string | null;
    stopReason: string | null;
  };
  actions: Array<{
    id: string;
    seq: number;
    kind: string;
    summary: string;
    gated: boolean;
  }>;
  framePreview: string | null;
}

const ROUTE_LABEL: Record<string, string> = {
  "tinker-ollama": "Local model on your machine (Tinker)",
  byok: "Your own model key",
  paid: "Oretha paid model",
  "free-pool": "Free try-it model — slower, limited minutes",
  mock: "Test mode",
};

export function PilotPanel() {
  const [status, setStatus] = useState<PilotStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [consented, setConsented] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [view, setView] = useState<SessionView | null>(null);
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const recognizerRef = useRef<SpeechRecognitionLike | null>(null);
  const whisper = useWhisperRecorder();
  const sessionId = view?.session.id ?? null;
  const live =
    view !== null &&
    !["done", "stopped", "error"].includes(view.session.status);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/pilot/status");
      const data = await res.json();
      if (!res.ok) throw new Error(data.message ?? "Could not load Pilot.");
      setStatus(data as PilotStatus);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load Pilot.");
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (!sessionId || !live) return;
    const timer = setInterval(async () => {
      const res = await fetch(`/api/pilot/session/${sessionId}`);
      if (res.ok) setView((await res.json()) as SessionView);
    }, 1500);
    return () => clearInterval(timer);
  }, [sessionId, live]);

  async function post(path: string, body: unknown) {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message ?? "Pilot request failed.");
    return data;
  }

  async function start() {
    if (!status) return;
    setBusy(true);
    setError(null);
    try {
      const data = await post("/api/pilot/session", {
        instruction,
        consentVersion: status.consentVersion,
      });
      const res = await fetch(`/api/pilot/session/${data.sessionId}`);
      if (res.ok) setView((await res.json()) as SessionView);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start Pilot.");
    } finally {
      setBusy(false);
    }
  }

  async function sessionOp(op: string, extra: Record<string, unknown> = {}) {
    if (!sessionId) return;
    setBusy(true);
    setError(null);
    try {
      await post(`/api/pilot/session/${sessionId}`, { op, ...extra });
      const res = await fetch(`/api/pilot/session/${sessionId}`);
      if (res.ok) setView((await res.json()) as SessionView);
      void loadStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Pilot request failed.");
    } finally {
      setBusy(false);
    }
  }

  async function getPairingCode() {
    try {
      const data = await post("/api/pilot/device", { op: "pairing-code" });
      setPairingCode(data.code as string);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not make a pairing code.");
    }
  }

  async function toggleDictation() {
    // Whisper first: record real audio, transcribe server-side.
    if (whisperRecorderSupported()) {
      if (whisper.recording) {
        const result = await whisper.stopAndTranscribe();
        if (result?.text) setInstruction(result.text);
        else if (whisper.error) setError(whisper.error);
        return;
      }
      setError(null);
      await whisper.start();
      return;
    }
    if (listening) {
      recognizerRef.current?.stop();
      setListening(false);
      return;
    }
    if (!speechRecognitionSupported()) {
      setError("Voice isn't available in this browser. Type the instruction instead.");
      return;
    }
    const rec = createRecognizer();
    if (!rec) return;
    recognizerRef.current = rec;
    rec.onresult = (event) => {
      const text = Array.from(event.results)
        .map((r) => r[0]?.transcript ?? "")
        .join(" ")
        .trim();
      if (text) setInstruction(text);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.start();
    setListening(true);
  }

  const pendingApproval = view?.actions
    .filter((a) => a.kind === "approval_requested")
    .at(-1);
  const awaiting = view?.session.status === "awaiting_approval" && pendingApproval;
  const minutesLeft = status
    ? Math.max(0, status.dailyMinutesCap - Math.floor(status.secondsUsedToday / 60))
    : 0;

  return (
    <main className="pad-safe-top mx-auto w-full max-w-[75rem] px-4 pt-6 pb-24">
      <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-gold">
        Oretha Pilot · Rolling out
      </p>
      <h1 className="mt-1 text-[26px] font-bold text-cream">
        Pilot drives your Windows PC
      </h1>
      <p className="mt-2 max-w-[42rem] text-[14px] leading-relaxed text-sand">
        Tell Pilot what to do and it works your desktop — clicking, typing,
        and navigating while you watch. It pauses before anything risky,
        and Stop halts it instantly. Windows first; the desktop companion
        is rolling out, so pairing below is how your PC connects when it
        reaches you.
      </p>

      {error && (
        <p role="alert" className="glass-card mt-4 rounded-[14px] p-4 text-[14px] text-cream">
          {error}
        </p>
      )}

      {!status && !error && (
        <p className="mt-6 text-[14px] text-sand">Loading Pilot…</p>
      )}

      {status && (
        <>
          <section className="glass-card mt-5 rounded-[16px] p-4">
            <h2 className="text-[15px] font-bold text-cream">Your setup</h2>
            <ul className="mt-2 space-y-1 text-[13.5px] text-sand">
              <li>
                Model:{" "}
                {status.route
                  ? `${ROUTE_LABEL[status.route] ?? status.route}${status.model ? ` (${status.model})` : ""}`
                  : "Not configured yet — add your own key in Settings."}
              </li>
              <li>
                {status.tinker
                  ? "Tinker local mode: unlimited minutes, fully on your machine."
                  : `Pilot minutes today: about ${minutesLeft} of ${status.dailyMinutesCap} left on the ${status.plan} plan. Your own key is unmetered.`}
              </li>
              <li>
                Paired PCs:{" "}
                {status.devices.length
                  ? status.devices.map((d) => d.name).join(", ")
                  : "none yet"}
              </li>
            </ul>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={getPairingCode}
                className="min-h-11 rounded-[12px] border border-white/15 px-4 text-[14px] font-semibold text-cream"
              >
                Pair this PC
              </button>
              {pairingCode && (
                <p className="text-[14px] text-sand">
                  Enter this code in the Oretha desktop app within 10
                  minutes:{" "}
                  <strong className="tracking-[0.2em] text-gold">{pairingCode}</strong>
                </p>
              )}
            </div>
          </section>

          {!consented && (
            <section className="glass-card mt-4 rounded-[16px] p-4">
              <h2 className="text-[15px] font-bold text-cream">
                Before Pilot touches your PC
              </h2>
              <ul className="mt-2 list-disc space-y-2 pl-5 text-[13.5px] leading-relaxed text-sand">
                {status.consentLines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => setConsented(true)}
                className="mt-4 min-h-11 rounded-[12px] bg-gold px-5 text-[14px] font-bold text-black"
              >
                I understand — continue
              </button>
            </section>
          )}

          {consented && !live && (
            <section className="glass-card mt-4 rounded-[16px] p-4">
              <label htmlFor="pilot-instruction" className="text-[15px] font-bold text-cream">
                What should Pilot do?
              </label>
              <textarea
                id="pilot-instruction"
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                rows={3}
                placeholder="Example: Open my downloads folder and sort it by date"
                className="mt-2 min-h-11 w-full rounded-[12px] border border-white/12 bg-canvas/60 px-3 py-2 text-[14px] text-cream placeholder:text-sand/70 outline-none focus:border-gold/60"
              />
              <div className="mt-3 flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={busy || !instruction.trim() || !status.route}
                  onClick={start}
                  className="min-h-11 rounded-[12px] bg-gold px-5 text-[14px] font-bold text-black disabled:opacity-50"
                >
                  Start Pilot
                </button>
                <button
                  type="button"
                  onClick={toggleDictation}
                  aria-pressed={listening || whisper.recording}
                  className="min-h-11 rounded-[12px] border border-white/15 px-4 text-[14px] font-semibold text-cream"
                >
                  {whisper.recording ? "Recording… tap to transcribe" : whisper.busy ? "Transcribing…" : listening ? "Listening… tap to stop" : "Push to talk"}
                </button>
              </div>
              {status.devices.length === 0 && (
                <p className="mt-3 text-[13px] text-sand">
                  No PC paired yet — Pilot needs the Oretha desktop companion
                  on Windows to move your mouse. Pair above when it reaches
                  you; starting a session now will wait for the companion.
                </p>
              )}
            </section>
          )}

          {view && (
            <section className="glass-card mt-4 rounded-[16px] p-4" aria-live="polite">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-[15px] font-bold text-cream">
                  Session: {view.session.status.replace(/_/g, " ")}
                </h2>
                {live && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => sessionOp("stop")}
                    className="min-h-11 rounded-[12px] bg-red-700 px-5 text-[14px] font-bold text-white disabled:opacity-50"
                  >
                    Stop Pilot
                  </button>
                )}
              </div>
              <p className="mt-1 text-[13.5px] text-sand">
                “{view.session.instruction}”
              </p>

              {view.framePreview && live && (
                // Transient preview only; frames are never stored.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={view.framePreview}
                  alt="Latest screen frame Pilot is looking at"
                  className="mt-3 w-full rounded-[12px] border border-white/10"
                />
              )}

              {awaiting && (
                <div className="mt-4 rounded-[14px] border border-gold/50 p-4">
                  <p className="text-[14px] font-bold text-cream">
                    Pilot is paused for your approval
                  </p>
                  <p className="mt-1 text-[13.5px] text-sand">
                    Next step: {pendingApproval.summary}
                  </p>
                  <div className="mt-3 flex gap-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        sessionOp("approve", { actionId: pendingApproval.id })
                      }
                      className="min-h-11 rounded-[12px] bg-gold px-5 text-[14px] font-bold text-black disabled:opacity-50"
                    >
                      Approve this step
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        sessionOp("deny", { actionId: pendingApproval.id })
                      }
                      className="min-h-11 rounded-[12px] border border-white/15 px-4 text-[14px] font-semibold text-cream disabled:opacity-50"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              )}

              {live && (
                <form
                  className="mt-4 flex flex-wrap gap-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (instruction.trim()) {
                      void sessionOp("interrupt", { instruction });
                    }
                  }}
                >
                  <label htmlFor="pilot-interrupt" className="sr-only">
                    Change Pilot&apos;s instruction
                  </label>
                  <input
                    id="pilot-interrupt"
                    value={instruction}
                    onChange={(e) => setInstruction(e.target.value)}
                    placeholder="Interrupt: do this instead…"
                    className="min-h-11 min-w-[16rem] flex-1 rounded-[12px] border border-white/12 bg-canvas/60 px-3 py-2 text-[14px] text-cream placeholder:text-sand/70 outline-none focus:border-gold/60"
                  />
                  <button
                    type="submit"
                    disabled={busy || !instruction.trim()}
                    className="min-h-11 rounded-[12px] border border-white/15 px-4 text-[14px] font-semibold text-cream disabled:opacity-50"
                  >
                    Interrupt
                  </button>
                  <button
                    type="button"
                    onClick={toggleDictation}
                    aria-pressed={listening || whisper.recording}
                    className="min-h-11 rounded-[12px] border border-white/15 px-4 text-[14px] font-semibold text-cream"
                  >
                    {whisper.recording ? "Recording…" : whisper.busy ? "Transcribing…" : listening ? "Listening…" : "Push to talk"}
                  </button>
                </form>
              )}

              <ol className="mt-4 space-y-2">
                {view.actions.map((a) => (
                  <li
                    key={a.id}
                    className="rounded-[10px] border border-white/8 px-3 py-2 text-[13.5px] text-sand"
                  >
                    <span className="font-semibold text-cream">
                      {a.kind.replace(/_/g, " ")}
                    </span>{" "}
                    — {a.summary}
                    {a.gated ? " (safety gate)" : ""}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </>
      )}
    </main>
  );
}
