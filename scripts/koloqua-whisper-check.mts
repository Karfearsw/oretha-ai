/**
 * Koloqua Whisper smoke check — mock providers, no network.
 * Run: npx tsx scripts/koloqua-whisper-check.mts
 */
import {
  buildVocabularyPrompt,
  byokWhisperProvider,
  koloquaCapSeconds,
  koloquaOverCap,
  transcribeAudio,
  whisperProvidersFromEnv,
  WhisperError,
} from "../src/lib/koloquaWhisper.ts";
import {
  extensionForMime,
  isAcceptedAudioMime,
  pickRecorderMimeType,
} from "../src/lib/koloquaRecorder.ts";

let failures = 0;
function check(name: string, ok: boolean, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

// Mime selection: iOS Safari (mp4 only) vs Chrome (webm/opus)
check(
  "iOS Safari picks audio/mp4",
  pickRecorderMimeType((m) => m === "audio/mp4") === "audio/mp4",
);
check(
  "Chrome picks webm/opus",
  pickRecorderMimeType(() => true) === "audio/webm;codecs=opus",
);
check("no support picks null", pickRecorderMimeType(() => false) === null);
check("extension mp4->m4a", extensionForMime("audio/mp4") === "m4a");
check("extension webm", extensionForMime("audio/webm;codecs=opus") === "webm");
check("accepted mime", isAcceptedAudioMime("audio/webm;codecs=opus"));
check("rejected mime", !isAcceptedAudioMime("video/mp4"));

// Vocabulary bias prompt carries exact spellings
const prompt = buildVocabularyPrompt(["STACKK", "Karfear", "Oretha"]);
check("vocab prompt has STACKK", prompt.includes("STACKK"));
check("vocab prompt two-K rule", prompt.includes("two K's"));
check("vocab prompt empty", buildVocabularyPrompt([]) === "");

// Env provider chain
const envProviders = whisperProvidersFromEnv({
  LLM_FREE_GROQ_API_KEY: "gsk-test",
});
check("free-pool groq key reused", envProviders[0]?.name === "groq");
check(
  "groq model is large-v3-turbo",
  envProviders[0]?.model === "whisper-large-v3-turbo",
);
check(
  "legacy free key honored for groq",
  whisperProvidersFromEnv({ LLM_FREE_API_KEY: "gsk-x" }).length === 1,
);
check(
  "legacy free key ignored for gemini",
  whisperProvidersFromEnv({
    LLM_FREE_API_KEY: "x",
    LLM_FREE_PROVIDER: "gemini",
  }).length === 0,
);
check(
  "fallback provider appended",
  whisperProvidersFromEnv({
    GROQ_API_KEY: "gsk-x",
    WHISPER_FALLBACK_API_KEY: "sk-x",
  }).length === 2,
);
check("no keys = no providers", whisperProvidersFromEnv({}).length === 0);

// BYOK gating
check(
  "byok groq unmetered source",
  byokWhisperProvider({ provider: "groq", apiKey: "k", baseUrl: "" })?.source ===
    "byok",
);
check(
  "byok anthropic cannot transcribe",
  byokWhisperProvider({ provider: "anthropic", apiKey: "k", baseUrl: "" }) ===
    null,
);

// Metering caps
check("free cap 10 min", koloquaCapSeconds("free") === 600);
check("pro cap 120 min", koloquaCapSeconds("pro") === 7200);
check("over cap detected", koloquaOverCap("free", 590, 20));
check("under cap ok", !koloquaOverCap("free", 100, 60));

// Mock transcription: vocabulary prompt + language sent, duration parsed
let seenForm: FormData | null = null;
const mockFetch = (async (_url: string, init: RequestInit) => {
  seenForm = init.body as FormData;
  return new Response(
    JSON.stringify({ text: "STACKK offer on Lee Avenue", duration: 12.4, language: "english" }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}) as typeof fetch;
const result = await transcribeAudio(
  envProviders,
  new Blob(["fake-audio"], { type: "audio/webm" }),
  "koloqua.webm",
  { language: "en", vocabulary: ["STACKK", "Karfear"] },
  mockFetch,
);
check("mock transcript returned", result.text.includes("STACKK"));
check("mock duration parsed", result.durationSeconds === 12.4);
check(
  "vocab prompt sent to provider",
  String(seenForm?.get("prompt") ?? "").includes("STACKK"),
);
check("language sent", seenForm?.get("language") === "en");
check("model sent", seenForm?.get("model") === "whisper-large-v3-turbo");

// Fallback: first provider 500s, second succeeds
let calls = 0;
const flakyFetch = (async () => {
  calls++;
  if (calls === 1) return new Response("boom", { status: 500 });
  return new Response(JSON.stringify({ text: "fallback worked", duration: 3 }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}) as typeof fetch;
const twoProviders = whisperProvidersFromEnv({
  GROQ_API_KEY: "gsk-x",
  WHISPER_FALLBACK_API_KEY: "sk-x",
});
const fb = await transcribeAudio(
  twoProviders,
  new Blob(["x"], { type: "audio/mp4" }),
  "koloqua.m4a",
  {},
  flakyFetch,
);
check("fallback chain works", fb.text === "fallback worked" && calls === 2);

// Not configured throws typed error
try {
  await transcribeAudio([], new Blob(["x"]), "koloqua.webm", {}, mockFetch);
  check("not-configured throws", false);
} catch (err) {
  check(
    "not-configured throws",
    err instanceof WhisperError && err.code === "not_configured",
  );
}

// Rate limit surfaces as rate_limited after chain exhausted
const rlFetch = (async () =>
  new Response("slow down", { status: 429 })) as typeof fetch;
try {
  await transcribeAudio(envProviders, new Blob(["x"]), "koloqua.webm", {}, rlFetch);
  check("rate limit typed", false);
} catch (err) {
  check(
    "rate limit typed",
    err instanceof WhisperError && err.code === "rate_limited",
  );
}

console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
