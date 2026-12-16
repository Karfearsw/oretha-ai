# Koloqua — Windows hotkey app + mobile extension plan

Date: 2026-12-12. Companion to EVALUATION-2026-12-12.md. Koloqua is
Benji's dictation tool (named Dec 12 — Koloqua, Liberian English):
free voice dictation that formats as you talk, by Oretha. The web free
tool ships first at aioretha.app/koloqua, alongside Prompt Forge. This
doc is the plan for the two surfaces on top of it. No timelines are
promised — sequence and honest limits only.

## The engine (already built, shared by every surface)

Three stages, from the Dec 12 evaluation:

1. **Decode** — faster-whisper with vocabulary biasing (`initial_prompt`
   styled sample + `hotwords`), so STACKK / FLIPSTACKK / STACKK10M
   (always two K's), Karfear, Jelleh, Ibby, Monty, Oretha, Luxe RM,
   Krahn come out right at the source. Web tool now records audio and transcribes server-side with
   Whisper large-v3-turbo on Groq (see docs/koloqua.md); the browser
   recognizer is only the signed-out fallback.
2. **Rule formatter** — deterministic: "new paragraph" / "new line" /
   "scratch that" commands, filler removal, vocabulary casing repairs.
   Ported to TypeScript in Oretha (`src/lib/dictation.ts`) and verified
   against the evaluation test cases; the Python original is
   `dictate.py` here.
3. **AI cleanup** — optional LLM pass (corrections, lists, numbers,
   per-app tone modes: prompt / message / email / note). On the web it
   rides Oretha's model plug (`/api/dictation/cleanup`, BYOK key first,
   server key fallback) and fails soft while billing is down.

Model upgrade queued: large-v3-turbo (~1.6 GB) over whisper-small when
Benji is well and on his Windows machine to test with his real voice.

## Windows hotkey app (the Wispr-killer surface)

Goal: hold a key anywhere in Windows, talk, release, formatted text
pastes at the cursor. Fully local stages 1–2; stage 3 optional.

- **Shell:** small tray app. Python first (reuses `dictate.py` and the
  existing faster-whisper venv as-is — fastest path to a working tool
  on his machine); Tauri later if it becomes a product other people
  install. Hotkey via a `keyboard`/`pynput`-class global hook,
  hold-to-talk with a toggle alternative.
- **Flow:** hold hotkey → record mic (16 kHz mono) → release → stage 1
  decode → stage 2 format → optional stage 3 cleanup via Oretha →
  paste at cursor (clipboard + Ctrl+V, prior clipboard restored).
- **Settings:** hotkey choice, model (small / large-v3-turbo), cleanup
  on/off, per-app mode mapping (prompt mode in Muse / Prompt Forge,
  message mode in DMs, email mode in mail), editable vocabulary file —
  the same dictionary as the web tool, synced by hand at first.
- **Learning loop:** hand-corrections he makes after pasting get
  offered back into the vocabulary/hotwords list. This is the feature
  Wispr charges for; ours is a text file he owns.
- **Honest limits:** decode latency on his Windows hardware is
  unverified (shared VM measured ~2.9x realtime with whisper-small;
  a 10-second dictation should land in ~2–4s — to be confirmed on his
  machine). Global hotkeys can clash with other apps; paste-at-cursor
  fails in some elevated/admin windows (Windows restriction, not ours).
  No installer/signing story yet — first version runs from a folder.

## Mobile extension path

Two steps, in order:

1. **PWA (near term).** Oretha already has a PWA/Store branch awaiting
   Benji's merge tap. Once that lands, /koloqua installs to the home
   screen like an app: tap, talk, copy formatted text, paste anywhere.
   Limits, honestly: browser speech recognition on iOS Safari is
   limited/unreliable compared to Chrome — the type-or-paste path and
   formatter still work everywhere; live dictation quality on iPhone
   is unverified until tested on his phone. A PWA cannot type into
   other apps — copy/paste is the bridge.
2. **True iOS keyboard extension (later, only if Koloqua earns it).**
   A custom keyboard is the only way to dictate inside every app on
   iPhone. What it requires: a native Swift keyboard extension, an
   Apple Developer account ($99/yr), App Store review, "full access"
   permission for mic/network (users must opt in, and Apple scrutinizes
   it), and on-device or server transcription within the keyboard's
   tight memory limits. That is a real product commitment — cost,
   review risk, maintenance — so it comes after the web tool and
   Windows app prove daily use. Android equivalent (input method
   service) is more permissive but he is on iPhone, so iOS is the bar.
   Until then, Wispr's free tier (2,000 words/week) remains the honest
   stopgap for in-app phone dictation.

## Sequence

1. Web free tool at /koloqua — built Dec 12, PR open for his merge tap.
2. Windows hotkey app on his machine, tested with his voice when well;
   large-v3-turbo download at the same sitting.
3. PWA install once the PWA branch merges.
4. iOS keyboard extension only if 1–3 show daily use worth $99/yr and
   App Store upkeep.

Nothing here needs a subscription. The engine was already his; Koloqua
is it learning his names, his commands, and how to format like it
means it — on every surface he talks to.
