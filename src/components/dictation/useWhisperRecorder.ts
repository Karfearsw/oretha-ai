"use client";

/**
 * Koloqua Whisper recorder — MediaRecorder capture + upload to
 * /api/koloqua/transcribe. Shared by the dictation page and Pilot
 * push-to-talk (the Whisper seam). iOS Safari records audio/mp4;
 * Chrome/Edge/Firefox record webm/opus. Level meter via Web Audio
 * analyser; upload progress via XMLHttpRequest (fetch has none).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  extensionForMime,
  pickRecorderMimeType,
  KOLOQUA_MAX_CLIP_SECONDS,
} from "@/lib/koloquaRecorder";

export interface TranscribeResponse {
  text: string;
  translatedText: string | null;
  translateNote: string | null;
  language: string | null;
  provider: string;
  model: string;
  source: "byok" | "server";
  durationSeconds: number;
  usage: {
    plan: string;
    metered: boolean;
    secondsUsedToday: number;
    capSeconds: number;
  };
}

export type RecorderState =
  | "idle"
  | "recording"
  | "uploading"
  | "transcribing"
  | "error";

export function whisperRecorderSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof MediaRecorder !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

export function useWhisperRecorder() {
  const [state, setState] = useState<RecorderState>("idle");
  const [level, setLevel] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
  const rafRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const cleanupStream = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    setLevel(0);
  }, []);

  useEffect(() => cleanupStream, [cleanupStream]);

  const start = useCallback(async () => {
    setError(null);
    if (!whisperRecorderSupported()) {
      setState("error");
      setError("Recording isn't available in this browser.");
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = pickRecorderMimeType((m) => MediaRecorder.isTypeSupported(m));
      const recorder = new MediaRecorder(
        stream,
        mime ? { mimeType: mime } : undefined,
      );
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      // Level meter (best-effort; recording works without it).
      try {
        const ctx = new AudioContext();
        audioCtxRef.current = ctx;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        ctx.createMediaStreamSource(stream).connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(data);
          const avg = data.reduce((a, b) => a + b, 0) / data.length;
          setLevel(Math.min(1, avg / 90));
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();
      } catch {
        /* meter optional */
      }
      startedAtRef.current = Date.now();
      setElapsed(0);
      timerRef.current = setInterval(() => {
        const secs = (Date.now() - startedAtRef.current) / 1000;
        setElapsed(secs);
        if (secs >= KOLOQUA_MAX_CLIP_SECONDS) {
          recorderRef.current?.stop();
        }
      }, 250);
      recorder.start(1000); // 1s chunks: long-form safe
      setState("recording");
      return true;
    } catch {
      cleanupStream();
      setState("error");
      setError("Mic blocked — allow microphone access and try again.");
      return false;
    }
  }, [cleanupStream]);

  /** Stop recording and transcribe. Resolves null on error (see error). */
  const stopAndTranscribe = useCallback(
    async (opts: {
      language?: string;
      vocabulary?: string[];
      translate?: boolean;
    } = {}): Promise<TranscribeResponse | null> => {
      const recorder = recorderRef.current;
      if (!recorder || recorder.state === "inactive") return null;
      const durationSeconds = Math.max(
        1,
        Math.round((Date.now() - startedAtRef.current) / 1000),
      );
      const mime = recorder.mimeType || "audio/webm";
      const blob = await new Promise<Blob>((resolve) => {
        recorder.onstop = () =>
          resolve(new Blob(chunksRef.current, { type: mime }));
        recorder.stop();
      });
      cleanupStream();
      recorderRef.current = null;
      if (blob.size === 0) {
        setState("error");
        setError("Nothing was recorded — try again, a little closer to the mic.");
        return null;
      }
      setState("uploading");
      setUploadPct(0);
      const form = new FormData();
      form.append("audio", blob, `koloqua.${extensionForMime(mime)}`);
      form.append("durationSeconds", String(durationSeconds));
      if (opts.language) form.append("language", opts.language);
      if (opts.vocabulary) form.append("vocabulary", JSON.stringify(opts.vocabulary));
      if (opts.translate) form.append("translate", "1");

      const result = await new Promise<TranscribeResponse | null>((resolve) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/koloqua/transcribe");
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            const pct = Math.round((e.loaded / e.total) * 100);
            setUploadPct(pct);
            if (pct >= 100) setState("transcribing");
          }
        };
        xhr.onload = () => {
          let data: (TranscribeResponse & { message?: string }) | null = null;
          try {
            data = JSON.parse(xhr.responseText) as TranscribeResponse & {
              message?: string;
            };
          } catch {
            /* handled below */
          }
          if (xhr.status >= 200 && xhr.status < 300 && data?.text !== undefined) {
            resolve(data);
          } else {
            setError(
              data?.message ??
                "Transcription couldn't run right now — try again.",
            );
            resolve(null);
          }
        };
        xhr.onerror = () => {
          setError("Upload failed — check your connection and try again.");
          resolve(null);
        };
        xhr.send(form);
      });
      setUploadPct(null);
      setState(result ? "idle" : "error");
      return result;
    },
    [cleanupStream],
  );

  const cancel = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.onstop = null;
      recorder.stop();
    }
    recorderRef.current = null;
    cleanupStream();
    setState("idle");
    setElapsed(0);
  }, [cleanupStream]);

  return {
    state,
    level,
    elapsed,
    uploadPct,
    error,
    start,
    stopAndTranscribe,
    cancel,
    recording: state === "recording",
    busy: state === "uploading" || state === "transcribing",
  };
}
