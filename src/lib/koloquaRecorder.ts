/**
 * Koloqua recorder helpers — pure, shared by the dictation page and
 * Pilot push-to-talk. No DOM access here so the smoke check can unit
 * test mime selection (the iOS Safari trap: no webm, audio/mp4 only).
 */

export const KOLOQUA_MAX_AUDIO_BYTES = 25 * 1024 * 1024; // Groq upload cap
export const KOLOQUA_MAX_CLIP_SECONDS = 600; // 10 minutes per clip
export const KOLOQUA_MIN_CLIP_SECONDS = 1;

/** Preference order: opus/webm where available, mp4 on iOS Safari. */
export const RECORDER_MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
  "audio/wav",
] as const;

export function pickRecorderMimeType(
  isTypeSupported: (mime: string) => boolean,
): string | null {
  for (const mime of RECORDER_MIME_CANDIDATES) {
    try {
      if (isTypeSupported(mime)) return mime;
    } catch {
      /* keep trying */
    }
  }
  return null;
}

export function extensionForMime(mime: string): string {
  const base = mime.split(";")[0].trim().toLowerCase();
  switch (base) {
    case "audio/webm":
      return "webm";
    case "audio/mp4":
    case "audio/m4a":
    case "audio/x-m4a":
      return "m4a";
    case "audio/ogg":
      return "ogg";
    case "audio/wav":
    case "audio/x-wav":
      return "wav";
    case "audio/mpeg":
      return "mp3";
    case "audio/flac":
      return "flac";
    default:
      return "webm";
  }
}

export const ACCEPTED_AUDIO_MIMES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/ogg",
  "audio/wav",
  "audio/x-wav",
  "audio/mpeg",
  "audio/flac",
]);

export function isAcceptedAudioMime(mime: string): boolean {
  return ACCEPTED_AUDIO_MIMES.has(mime.split(";")[0].trim().toLowerCase());
}

/** Languages offered in the UI. "" = let Whisper detect. */
export const KOLOQUA_LANGUAGES: Array<{ code: string; label: string }> = [
  { code: "", label: "Auto-detect" },
  { code: "en", label: "English" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "pt", label: "Portuguese" },
  { code: "ar", label: "Arabic" },
  { code: "sw", label: "Swahili" },
  { code: "ha", label: "Hausa" },
  { code: "yo", label: "Yoruba" },
  { code: "ig", label: "Igbo" },
  { code: "am", label: "Amharic" },
  { code: "de", label: "German" },
  { code: "zh", label: "Chinese" },
  { code: "hi", label: "Hindi" },
];
