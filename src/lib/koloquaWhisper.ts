/**
 * Koloqua stage 1, server side: Whisper transcription.
 *
 * Why: the Web Speech API transcript was the accuracy bottleneck
 * (owner verdict Dec 13, 2026 — worse than Apple native dictation).
 * The browser now records real audio and this module sends it to
 * Whisper large-v3-turbo on Groq's free tier, vocabulary-biased at
 * decode time via the prompt parameter, so STACKK / Karfear / Oretha
 * come out right at the source instead of being patched after.
 *
 * Provider chain (OpenAI-compatible /audio/transcriptions):
 *   1. User BYOK key when their provider is Groq or OpenAI (unmetered)
 *   2. Server Groq key: GROQ_API_KEY, else LLM_FREE_GROQ_API_KEY,
 *      else the legacy LLM_FREE_API_KEY when LLM_FREE_PROVIDER=groq
 *   3. Optional fallback: WHISPER_FALLBACK_API_KEY + _BASE_URL + _MODEL
 * No key is ever accepted from the request body.
 */

import { DEFAULT_VOCABULARY } from "@/lib/dictation";
import { KOLOQUA_MAX_CLIP_SECONDS } from "@/lib/koloquaRecorder";

export interface WhisperProvider {
  name: string;
  apiKey: string;
  baseUrl: string;
  model: string;
  /** byok = user's own key (unmetered); server = Oretha's (metered) */
  source: "byok" | "server";
}

export const GROQ_WHISPER_MODEL = "whisper-large-v3-turbo";
export const OPENAI_WHISPER_MODEL = "whisper-1";

type Env = Record<string, string | undefined>;

export function whisperProvidersFromEnv(env: Env = process.env): WhisperProvider[] {
  const providers: WhisperProvider[] = [];
  const groqKey =
    env.GROQ_API_KEY?.trim() ||
    env.LLM_FREE_GROQ_API_KEY?.trim() ||
    ((env.LLM_FREE_PROVIDER ?? "groq").trim().toLowerCase() === "groq"
      ? env.LLM_FREE_API_KEY?.trim()
      : undefined);
  if (groqKey) {
    providers.push({
      name: "groq",
      apiKey: groqKey,
      baseUrl: (env.WHISPER_GROQ_BASE_URL ?? "https://api.groq.com/openai/v1").replace(/\/$/, ""),
      model: env.WHISPER_MODEL?.trim() || GROQ_WHISPER_MODEL,
      source: "server",
    });
  }
  const fbKey = env.WHISPER_FALLBACK_API_KEY?.trim();
  if (fbKey) {
    providers.push({
      name: env.WHISPER_FALLBACK_NAME?.trim() || "fallback",
      apiKey: fbKey,
      baseUrl: (env.WHISPER_FALLBACK_BASE_URL ?? "https://api.openai.com/v1").replace(/\/$/, ""),
      model: env.WHISPER_FALLBACK_MODEL?.trim() || OPENAI_WHISPER_MODEL,
      source: "server",
    });
  }
  return providers;
}

/** BYOK whisper provider when the user's stored key can transcribe. */
export function byokWhisperProvider(cfg: {
  provider: string;
  apiKey: string;
  baseUrl: string;
} | null): WhisperProvider | null {
  if (!cfg?.apiKey) return null;
  const provider = cfg.provider.trim().toLowerCase();
  if (provider === "groq") {
    return {
      name: "groq",
      apiKey: cfg.apiKey,
      baseUrl: (cfg.baseUrl || "https://api.groq.com/openai/v1").replace(/\/$/, ""),
      model: GROQ_WHISPER_MODEL,
      source: "byok",
    };
  }
  if (provider === "openai") {
    return {
      name: "openai",
      apiKey: cfg.apiKey,
      baseUrl: (cfg.baseUrl || "https://api.openai.com/v1").replace(/\/$/, ""),
      model: OPENAI_WHISPER_MODEL,
      source: "byok",
    };
  }
  return null;
}

/**
 * Vocabulary bias prompt. Whisper treats the prompt as prior context,
 * so a styled sample sentence carrying the exact spellings biases
 * decode toward them far better than a bare word list.
 */
export function buildVocabularyPrompt(
  vocabulary: string[] = DEFAULT_VOCABULARY,
): string {
  const terms = [...new Set(vocabulary.map((v) => v.trim()).filter(Boolean))].slice(0, 100);
  if (terms.length === 0) return "";
  return (
    `Dictation by Benjamin Karfear, also known as Benji Jelleh. ` +
    `Names and terms spelled exactly: ${terms.join(", ")}. ` +
    `STACKK, FLIPSTACKK, and STACKK10M always use two K's.`
  );
}

export interface TranscribeResult {
  text: string;
  provider: string;
  model: string;
  source: "byok" | "server";
  /** Provider-reported audio duration when available. */
  durationSeconds: number | null;
  language: string | null;
}

export class WhisperError extends Error {
  code: "not_configured" | "provider_error" | "rate_limited";
  constructor(code: WhisperError["code"], message: string) {
    super(message);
    this.name = "WhisperError";
    this.code = code;
  }
}

type FetchImpl = typeof fetch;

async function transcribeWith(
  provider: WhisperProvider,
  audio: Blob,
  filename: string,
  opts: { language?: string; vocabulary?: string[] },
  fetchImpl: FetchImpl,
): Promise<TranscribeResult> {
  const form = new FormData();
  form.append("file", audio, filename);
  form.append("model", provider.model);
  form.append("response_format", "verbose_json");
  form.append("temperature", "0");
  const prompt = buildVocabularyPrompt(opts.vocabulary);
  if (prompt) form.append("prompt", prompt);
  if (opts.language) form.append("language", opts.language);

  const res = await fetchImpl(`${provider.baseUrl}/audio/transcriptions`, {
    method: "POST",
    headers: { authorization: `Bearer ${provider.apiKey}` },
    body: form,
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new WhisperError(
      res.status === 429 ? "rate_limited" : "provider_error",
      `${provider.name} transcription failed (${res.status}): ${detail.slice(0, 200)}`,
    );
  }
  const data = (await res.json().catch(() => null)) as {
    text?: string;
    duration?: number;
    language?: string;
  } | null;
  if (!data || typeof data.text !== "string") {
    throw new WhisperError("provider_error", `${provider.name} returned no transcript`);
  }
  return {
    text: data.text.trim(),
    provider: provider.name,
    model: provider.model,
    source: provider.source,
    durationSeconds:
      typeof data.duration === "number" && data.duration > 0
        ? Math.min(data.duration, KOLOQUA_MAX_CLIP_SECONDS)
        : null,
    language: data.language ?? null,
  };
}

/** Try each provider in order; first success wins. */
export async function transcribeAudio(
  providers: WhisperProvider[],
  audio: Blob,
  filename: string,
  opts: { language?: string; vocabulary?: string[] } = {},
  fetchImpl: FetchImpl = fetch,
): Promise<TranscribeResult> {
  if (providers.length === 0) {
    throw new WhisperError(
      "not_configured",
      "Transcription isn't connected yet — no Groq key is set on the server.",
    );
  }
  let lastError: unknown = null;
  for (const provider of providers) {
    try {
      return await transcribeWith(provider, audio, filename, opts, fetchImpl);
    } catch (err) {
      lastError = err;
      console.error(`[koloqua] ${provider.name} failed, trying next:`, err);
    }
  }
  throw lastError instanceof WhisperError
    ? lastError
    : new WhisperError("provider_error", "Transcription failed on every provider.");
}

/** Plan metering: daily Koloqua minutes. BYOK is unmetered. */
export const KOLOQUA_DAILY_MINUTES: Record<string, number> = {
  free: 10,
  pro: 120,
  team: 300,
};

export function koloquaCapSeconds(plan: string): number {
  return (KOLOQUA_DAILY_MINUTES[plan] ?? KOLOQUA_DAILY_MINUTES.free) * 60;
}

export function koloquaOverCap(plan: string, secondsUsedToday: number, clipSeconds: number): boolean {
  return secondsUsedToday + clipSeconds > koloquaCapSeconds(plan);
}
