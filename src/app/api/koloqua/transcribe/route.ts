import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getEntitlement, todayKey } from "@/lib/billing";
import { prisma } from "@/lib/prisma";
import { userProviderConfig } from "@/lib/userLlm";
import { chatComplete } from "@/lib/llm";
import { DEFAULT_VOCABULARY } from "@/lib/dictation";
import {
  extensionForMime,
  isAcceptedAudioMime,
  KOLOQUA_MAX_AUDIO_BYTES,
  KOLOQUA_MAX_CLIP_SECONDS,
} from "@/lib/koloquaRecorder";
import {
  byokWhisperProvider,
  koloquaCapSeconds,
  koloquaOverCap,
  transcribeAudio,
  whisperProvidersFromEnv,
  WhisperError,
  type WhisperProvider,
} from "@/lib/koloquaWhisper";

/* POST /api/koloqua/transcribe — Koloqua stage 1 (Whisper).
 *
 * Multipart form: audio (file), language?, vocabulary? (JSON array),
 * durationSeconds? (client-measured), translate? ("1" = also return
 * English translation via the model layer, labeled as such).
 *
 * Signed-in only: server transcription costs quota, so the free
 * no-account surface stays on the browser recognizer (labeled lower
 * accuracy in the UI). BYOK Groq/OpenAI keys ride first and are
 * unmetered; server-key minutes meter per plan per UTC day.
 * Audio is processed transiently and never stored.
 */

function humanError(status: number, error: string, message: string) {
  return NextResponse.json({ error, message }, { status });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return humanError(
      401,
      "unauthorized",
      "High-accuracy transcription needs a free Oretha account — sign in, or use the browser recognizer below.",
    );
  }
  if (!user.setupCompleted) {
    return humanError(403, "setup_required", "Finish setting up your Oretha account first.");
  }

  const form = await req.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!form || !(audio instanceof Blob) || audio.size === 0) {
    return humanError(400, "bad_request", "No audio was received — try recording again.");
  }
  if (audio.size > KOLOQUA_MAX_AUDIO_BYTES) {
    return humanError(413, "too_large", "That clip is too large — keep recordings under 10 minutes.");
  }
  const mime = audio.type || "audio/webm";
  if (!isAcceptedAudioMime(mime)) {
    return humanError(415, "unsupported_media", "That audio format isn't supported — record in the browser instead.");
  }
  const languageRaw = form.get("language");
  const language =
    typeof languageRaw === "string" && /^[a-z]{2,3}$/.test(languageRaw)
      ? languageRaw
      : undefined;
  const durationRaw = Number(form.get("durationSeconds"));
  const clientSeconds =
    Number.isFinite(durationRaw) && durationRaw > 0
      ? Math.min(Math.ceil(durationRaw), KOLOQUA_MAX_CLIP_SECONDS)
      : 60;
  if (clientSeconds > KOLOQUA_MAX_CLIP_SECONDS) {
    return humanError(413, "too_long", "Keep each recording under 10 minutes.");
  }
  let vocabulary = DEFAULT_VOCABULARY;
  const vocabRaw = form.get("vocabulary");
  if (typeof vocabRaw === "string" && vocabRaw) {
    try {
      const parsed = JSON.parse(vocabRaw) as unknown;
      if (Array.isArray(parsed) && parsed.every((v) => typeof v === "string" && v.length <= 80)) {
        vocabulary = parsed.slice(0, 100);
      }
    } catch {
      /* defaults still work */
    }
  }
  const translate = form.get("translate") === "1";

  // Provider chain: BYOK first (unmetered), then server keys (metered).
  const byok = byokWhisperProvider(await userProviderConfig(user.id).catch(() => null));
  const providers: WhisperProvider[] = [
    ...(byok ? [byok] : []),
    ...whisperProvidersFromEnv(),
  ];
  if (providers.length === 0) {
    return humanError(
      503,
      "not_configured",
      "High-accuracy transcription isn't connected yet — add your own Groq key in Settings, or use the browser recognizer below.",
    );
  }

  const entitlement = await getEntitlement(user.id).catch(() => null);
  const plan = entitlement?.plan ?? "free";
  const day = todayKey();
  const metered = !byok;
  let secondsUsedToday = 0;
  if (metered) {
    const row = await prisma.koloquaUsageDay
      .findUnique({ where: { userId_day: { userId: user.id, day } } })
      .catch(() => null);
    secondsUsedToday = row?.secondsUsed ?? 0;
    if (koloquaOverCap(plan, secondsUsedToday, clientSeconds)) {
      return humanError(
        429,
        "koloqua_limit",
        `You've used today's ${Math.round(koloquaCapSeconds(plan) / 60)} Koloqua minutes on the ${plan} plan. It resets tomorrow (UTC) — or add your own Groq key in Settings for unmetered dictation.`,
      );
    }
  }

  let result;
  try {
    result = await transcribeAudio(
      providers,
      audio,
      `koloqua.${extensionForMime(mime)}`,
      { language, vocabulary },
    );
  } catch (err) {
    console.error("[koloqua/transcribe] failed:", err);
    if (err instanceof WhisperError && err.code === "rate_limited") {
      return humanError(429, "rate_limited", "Transcription is busy right now — wait a moment and try again.");
    }
    if (err instanceof WhisperError && err.code === "not_configured") {
      return humanError(503, "not_configured", err.message);
    }
    return humanError(502, "provider_error", "Transcription couldn't run right now — your recording wasn't saved. Try again.");
  }

  const billedSeconds = Math.max(
    1,
    Math.ceil(result.durationSeconds ?? clientSeconds),
  );
  if (result.source === "server") {
    await prisma.koloquaUsageDay
      .upsert({
        where: { userId_day: { userId: user.id, day } },
        create: { userId: user.id, day, secondsUsed: billedSeconds, requests: 1 },
        update: {
          secondsUsed: { increment: billedSeconds },
          requests: { increment: 1 },
        },
      })
      .catch((e) => console.error("[koloqua] metering write failed:", e));
    secondsUsedToday += billedSeconds;
  }

  // Optional translate-to-English via the model layer, honestly labeled.
  let translatedText: string | null = null;
  let translateNote: string | null = null;
  if (translate && result.text && result.language !== "english" && language !== "en") {
    try {
      translatedText = await chatComplete(
        [
          {
            role: "system",
            content:
              "Translate the user's dictated text into natural English. Preserve names and terms exactly as spelled. Output only the translation.",
          },
          { role: "user", content: result.text },
        ],
        { userId: user.id, maxTokens: 2048, temperature: 0.2, skipSafetyFloor: true },
      );
    } catch {
      translateNote = "Translation couldn't run — the original transcript is ready below.";
    }
  }

  return NextResponse.json({
    text: result.text,
    translatedText,
    translateNote,
    language: result.language,
    provider: result.provider,
    model: result.model,
    source: result.source,
    durationSeconds: billedSeconds,
    usage: {
      plan,
      metered: result.source === "server",
      secondsUsedToday,
      capSeconds: koloquaCapSeconds(plan),
    },
  });
}
