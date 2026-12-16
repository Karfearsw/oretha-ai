# Koloqua — Whisper dictation

Date: 2026-12-16. Koloqua is Oretha's dictation tool
(aioretha.app/koloqua). Owner verdict Dec 13, 2026: the browser
recognizer's accuracy was unacceptable next to Apple native
dictation. This build replaces stage 1 with real Whisper.

## Architecture (three stages)

1. **Decode — Whisper large-v3-turbo, server-side.** The browser
   records real audio (MediaRecorder: webm/opus on Chrome/Edge/
   Firefox, mp4 on iOS Safari) and uploads it to
   `POST /api/koloqua/transcribe`. The server sends it to Groq's
   Whisper endpoint with a vocabulary-bias prompt built from the
   user's dictionary, so STACKK / FLIPSTACKK / STACKK10M (always two
   K's), Karfear, Jelleh, Oretha, Luxe RM come out right at decode.
   Audio is processed transiently and never stored.
2. **Rule formatter** — deterministic, client-side
   (`src/lib/dictation.ts`): spoken commands, filler removal,
   vocabulary casing repairs. Unchanged.
3. **AI cleanup** — optional LLM pass (`/api/dictation/cleanup`),
   now with an "AI cleanup after" auto toggle. Unchanged rules.

Pilot push-to-talk uses the same transcription API; the browser
recognizer remains only as a labeled lower-accuracy fallback when
recording is unavailable or the visitor is signed out.

## Provider chain

1. User BYOK key when their stored provider is Groq or OpenAI —
   rides first, unmetered.
2. Server Groq key: `GROQ_API_KEY`, else `LLM_FREE_GROQ_API_KEY`,
   else legacy `LLM_FREE_API_KEY` when `LLM_FREE_PROVIDER=groq`.
   Model `whisper-large-v3-turbo` (override `WHISPER_MODEL`).
3. Optional fallback: `WHISPER_FALLBACK_API_KEY` +
   `WHISPER_FALLBACK_BASE_URL` + `WHISPER_FALLBACK_MODEL`
   (any OpenAI-compatible `/audio/transcriptions`).

No key is ever accepted from the request body.

## Metering and caps

- Signed-in only for Whisper (server quota). Signed-out visitors
  keep the browser recognizer + formatter, labeled honestly.
- Daily minutes per UTC day: Free 10, Pro 120, Team 300.
  BYOK unmetered. Counted in `KoloquaUsageDay` from the
  provider-reported duration.
- Per clip: 10 minutes max, 25 MB max (Groq upload cap).
- Dictionary syncs per user (`User.koloquaVocabulary`,
  `GET/PUT /api/koloqua/dictionary`); device-local copy remains
  for signed-out use.
- Language select + optional translate-to-English via the model
  layer, labeled as a translation next to the original transcript.

## Accuracy expectations (honest)

Whisper large-v3-turbo is a frontier transcription model and
should stand next to Apple native dictation on clear speech, with
two advantages Apple doesn't offer: vocabulary biasing toward the
user's dictionary, and the formatter/cleanup stages. It is not
magic: heavy background noise, far-field mics, and overlapping
speakers still degrade it, and unlike Apple's on-device dictation
it needs a network round trip (record → upload → transcribe), so
text lands after you stop talking, not word-by-word live. Real
accuracy on the owner's voice needs his device test with a real
Groq key — that verification is still owed.

## Costs and free limits

Groq's free tier covers Whisper with rate limits that change over
time — check the Groq console for the current audio limits before
quoting numbers externally. The plan caps above are Oretha's
fairness limits, sized so the pooled free key is not drained by
one user; BYOK removes them. Paid Groq Whisper pricing is per
audio hour and cheap relative to chat tokens, but verify current
pricing in the console before setting Pro margins.

## Owner steps to go live

1. Merge tap for `feature/koloqua-whisper`, fork sync, deploy
   (self-migrating deploy applies `20261216120000_koloqua_whisper`).
2. Set `GROQ_API_KEY` (or reuse the free-pool Groq key) in Vercel
   env for the Ocean Luxe project. Never paste keys in chat.
3. Sign in on iPhone, open /koloqua, dictate a paragraph with
   STACKK/Karfear/Oretha in it, compare against Apple dictation.
4. Test Pilot push-to-talk the same way.
