# Oretha Pilot — computer use, Phase 1

Pilot watches your Windows screen and works it for you — clicking,
typing, scrolling, navigating — while you watch, interrupt, approve,
or stop it. Windows-first. Rolling out: not yet verified on a real
Windows machine with a signed build.

## Why this shape (research, Dec 15, 2026)

OpenAI's Skydive (launched Dec 14, 2026) streams continuous desktop
video + microphone audio into a frontier model and interleaves
actions mid-sentence. Public vision APIs are request/response, so
that architecture cannot be replicated Phase 1. The honest
equivalent, and what Pilot is:

- **Fast pruned screenshot loop** — frame downscaled to 1280px,
  frame-diff skip on a static screen, one structured action per step.
- **Windows element hints** — control names/bounds and password-field
  detection from Win32 window enumeration supplement the screenshot
  (full UI Automation tree walking is the next increment;
  canvas/Electron surfaces lean on the vision model).
- **Deterministic safety gates** in code, not model-trusted.

Skydive reference points (vendor-reported, launch coverage Dec 14):
17×/26× action-response speed claims; whole-task benchmark roughly
11 → 2 minutes at similar accuracy; macOS-only at launch, Windows
"soon" with no date; Pro/Business Premium with weekly caps of
roughly 5–25 hours (Default) and 2.7 hours (Fastest) because
continuous control is compute-intensive; pauses before sending and
permanent deletion; no screen video/audio retention or training,
flagged sessions may retain transcript/action records; mouse-move
override and double-Escape stop.

**Pilot claims no speed parity.** Expect seconds per action on cloud
vision, slower on local models. The wedge is platform (Windows
first), price (BYOK / free try-it / local), and privacy (Tinker).

## Phase 1 vs Skydive (honest table)

| | Skydive | Oretha Pilot Phase 1 |
|---|---|---|
| Platform | macOS | **Windows-first**, macOS later |
| Perception | Continuous video + audio stream | Screenshot loop + element hints |
| Voice | Streaming, interrupt mid-sentence | Push-to-talk + typed, interrupt button |
| Speed | 17–26× claims | Seconds/action; no speed claims |
| Safety | Pause send/delete, list unpublished | Deterministic gates: send/submit/pay/delete/install/credentials, approval with exact details |
| Privacy | No video/audio retention | Frames transient, transcript only, per-session consent; Tinker fully local |
| Price | Pro $100+/mo with caps | BYOK unmetered / free 5 min/day try-it / Pro 120 min/day / Tinker unlimited local |

## Architecture

```
Windows companion (Tauri/Rust)          Oretha server (Next.js)
─────────────────────────────           ────────────────────────
capture frame (xcap, 1280px JPEG) ───▶  POST /api/pilot/session/[id] {op:step}
element hints (Win32 enum)              safety floor on instruction
                                        vision model → action JSON
execute action (enigo SendInput) ◀───   deterministic gate:
pill UI + approval card                   allow / approval / block
kill switch (pill + Ctrl+Alt+S)         transcript persisted, frames never
device token (paired, revocable)        per-plan minute metering
```

- **Companion** (`desktop/src-tauri/src/pilot.rs`): capture, input
  injection, always-on-top pill excluded from capture
  (`WDA_EXCLUDEFROMCAPTURE`), clicks inside the pill rectangle
  refused, global hotkeys Ctrl+Alt+S (stop) / Ctrl+Alt+P (pause).
  IPC is capability-scoped to the pill window only; the remote-origin
  main window can never reach input injection.
- **Server** (`src/lib/pilot*.ts`, `src/app/api/pilot/**`): sessions,
  pairing codes → hashed device tokens, step loop, gates, metering,
  transcript. Panel at `/pilot` (consent, status, frame preview,
  action feed, approvals, interrupt, push-to-talk).
- **Voice**: push-to-talk via the existing dictation path; the
  Whisper upgrade plugs into the same seam. Typed commands always work.

## Safety model

- Input only inside a user-started session. Kill switch flips an
  atomic flag checked before every injection.
- **Hard block**: typing into a password field; card-shaped numbers;
  password/PIN/one-time-code entry. Pilot asks the human instead.
- **Approval gate**: send, submit, publish, pay, purchase, delete,
  install, sign-in/grant — paused with exact details in panel + pill.
- Never elevated. UAC, secure desktop, lock screen, and admin
  windows are unreachable (UIPI); Pilot pauses, human completes.
  Pilot never approves UAC.
- Per-session action cap (300), heartbeat auto-stop (30s), safety
  floor on every instruction/interrupt.
- Frames: processed live, held only in a 60s in-memory preview
  cache, never written to the database. Transcript = actions only.

## Model routing + cost

Route order: **Tinker Ollama → BYOK → paid (Pro) → free pool**.

| Route | Est. cost @1 action/2s | Notes |
|---|---|---|
| Gemini Flash-Lite (paid) | ~$0.022/min | Cheapest credible paid vision |
| GPT Terra-class (paid) | ~$0.063/min | API loop ≠ streaming |
| Claude Sonnet-class (paid) | ~$0.132/min | Plus tool overhead |
| Groq free | — | ~3 actions/min, ~78/day: demo only |
| Gemini free | — | Account-specific limits; don't send private desktops (data-use terms) |
| Ollama local (Tinker) | $0 API | `qwen2.5vl:7b` 5.97GB / `qwen3-vl:8b` 6.19GB, ~8GB VRAM/RAM; 3–4B variants 3.2–3.3GB; CPU-only likely too slow; grounding unbenchmarked |

Estimates from Dec 15, 2026 research; verify provider pricing before
quoting externally. Plan caps follow the math: Free 5 min/day
try-it, Pro 120, Team 300; BYOK and Tinker unmetered (own cost).

Env: `PILOT_VISION_PROVIDER/API_KEY/MODEL/BASE_URL` override the
paid route (falls back to `LLM_*`); `OLLAMA_VISION_MODEL`,
`OLLAMA_BASE_URL` for Tinker. The model must support images.

## Tinker local mode

`ORETHA_TINKER=1` forces the local route: companion pairs against
your local Oretha instance (enter its address in the pill), frames
go to your Ollama vision model, nothing leaves the machine.
`ollama pull qwen2.5vl:7b` first. Expect slower, less accurate
grounding than cloud frontier models — fully private in exchange.

## Phase 2 (documented, not promised)

Streaming perception (continuous capture + incremental model calls),
full UI Automation tree + exact control invocation, crop-zoom for
small text, Whisper streaming voice with mid-sentence interrupt,
macOS companion, DPAPI-wrapped device token storage.

## Owner steps

1. Merge tap → fork sync → deploy (migration
   `20261215120000_oretha_pilot` rides the self-migrating build).
2. Windows device test: build/sign desktop app (CI `cargo check` is
   the compile gate until then), pair PC from `/pilot`, run a benign
   task, test approval gate + kill switch + password block.
3. Model key: BYOK in Settings, or set `PILOT_VISION_*` in Vercel.
4. Tinker test: pull vision model, pair against local instance.

## Unverified

Rust companion not compiled locally (no toolchain on the build VM);
CI/Windows build is the gate. Real device ceremony, grounding
accuracy, local-model latency, and visual widths need the Windows
test above.
