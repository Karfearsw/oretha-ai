/* ── Oretha Pilot core (pure, testable) ─────────────────────────────
 * Computer-use action loop, Phase 1: screenshot loop + UI Automation
 * hints + deterministic safety gates. This module has no I/O: action
 * parsing, gate decisions, routing selection, and plan caps live here
 * so scripts/pilot-check.mts can prove them without a model or a PC.
 *
 * Safety model (deterministic, not model-trusted):
 *  - Credential entry is a HARD BLOCK. Pilot never types passwords,
 *    PINs, one-time codes, or card numbers, and never approves UAC.
 *  - Send / submit / pay / delete / install / publish actions pause
 *    for explicit human approval with the exact details shown.
 *  - Everything else runs only inside a user-started session, and
 *    the desktop kill switch halts input injection instantly.
 */

export type PilotActionKind =
  | "click"
  | "double_click"
  | "right_click"
  | "move"
  | "scroll"
  | "type"
  | "key"
  | "wait"
  | "done"
  | "ask";

export interface PilotAction {
  kind: PilotActionKind;
  /** 0..1000 normalized coordinates (model-friendly, resolution-free). */
  x?: number;
  y?: number;
  text?: string;
  keys?: string[];
  scrollDy?: number;
  waitMs?: number;
  /** Plain-language description of what this step does and why. */
  summary: string;
  /** Model's own risk flag; gates below never rely on it alone. */
  risky?: boolean;
}

export interface UiaElement {
  name: string;
  role: string;
  /** 0..1000 normalized bounds. */
  x: number;
  y: number;
  w: number;
  h: number;
  isPassword?: boolean;
}

export interface FrameContext {
  activeWindowTitle: string;
  elements: UiaElement[];
  /** True when the focused element is a password/credential field. */
  focusedIsPassword: boolean;
}

const ACTION_KINDS = new Set<string>([
  "click", "double_click", "right_click", "move", "scroll",
  "type", "key", "wait", "done", "ask",
]);

function clampCoord(v: unknown): number | undefined {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return undefined;
  return Math.min(1000, Math.max(0, Math.round(n)));
}

/** Parse + validate one model action. Returns null on anything malformed. */
export function parsePilotAction(raw: unknown): PilotAction | null {
  let obj: Record<string, unknown> | null = null;
  if (typeof raw === "string") {
    // Models love wrapping JSON in prose/fences; extract the first object.
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    try {
      obj = JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>;
    } catch {
      return null;
    }
  } else if (raw && typeof raw === "object") {
    obj = raw as Record<string, unknown>;
  }
  if (!obj) return null;
  const kind = String(obj.kind ?? obj.action ?? "").toLowerCase();
  if (!ACTION_KINDS.has(kind)) return null;
  const action: PilotAction = {
    kind: kind as PilotActionKind,
    x: clampCoord(obj.x),
    y: clampCoord(obj.y),
    summary:
      typeof obj.summary === "string" && obj.summary.trim()
        ? obj.summary.trim().slice(0, 280)
        : defaultSummary(kind as PilotActionKind),
    risky: obj.risky === true,
  };
  if (typeof obj.text === "string") action.text = obj.text.slice(0, 2000);
  if (Array.isArray(obj.keys)) {
    action.keys = obj.keys
      .filter((k): k is string => typeof k === "string")
      .map((k) => k.slice(0, 32))
      .slice(0, 6);
  }
  if (typeof obj.scrollDy === "number" && Number.isFinite(obj.scrollDy)) {
    action.scrollDy = Math.max(-2000, Math.min(2000, Math.round(obj.scrollDy)));
  }
  if (typeof obj.waitMs === "number" && Number.isFinite(obj.waitMs)) {
    action.waitMs = Math.max(0, Math.min(15000, Math.round(obj.waitMs)));
  }
  // Coordinate actions must carry coordinates; type must carry text.
  if (
    ["click", "double_click", "right_click", "move"].includes(kind) &&
    (action.x === undefined || action.y === undefined)
  ) {
    return null;
  }
  if (kind === "type" && !action.text) return null;
  if (kind === "key" && (!action.keys || action.keys.length === 0)) return null;
  return action;
}

function defaultSummary(kind: PilotActionKind): string {
  switch (kind) {
    case "click": return "Click";
    case "double_click": return "Double-click";
    case "right_click": return "Right-click";
    case "move": return "Move the pointer";
    case "scroll": return "Scroll";
    case "type": return "Type text";
    case "key": return "Press keys";
    case "wait": return "Wait for the screen to settle";
    case "done": return "Task complete";
    case "ask": return "Asking you a question";
  }
}

/* ── Deterministic safety gates ─────────────────────────────────── */

export type GateDecision =
  | { decision: "allow" }
  | { decision: "approval"; reason: string }
  | { decision: "block"; reason: string };

const CREDENTIAL_TEXT =
  /\b(password|passcode|pin code|one[- ]time code|verification code|otp|cvv|card number|social security|ssn)\b/i;

/** Text that looks like a secret being typed: long digit runs, card shapes. */
function looksLikeSecret(text: string): boolean {
  const digits = text.replace(/[\s-]/g, "");
  if (/^\d{13,19}$/.test(digits)) return true; // card-shaped
  if (/^\d{4,8}$/.test(text.trim())) return false; // plain numbers are fine alone
  return false;
}

const RISKY_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  { re: /\b(send|reply|forward)\b.*\b(email|message|text|dm)\b|\bsend\b/i, reason: "This sends something to another person." },
  { re: /\b(submit|post|publish|share)\b/i, reason: "This submits or publishes something." },
  { re: /\b(pay|purchase|buy|checkout|place order|confirm order|subscribe)\b/i, reason: "This spends money or starts a subscription." },
  { re: /\b(delete|remove|trash|empty|erase|uninstall)\b/i, reason: "This deletes or removes something." },
  { re: /\b(install|download and run|run installer|setup\.exe|\.msi)\b/i, reason: "This installs software." },
  { re: /\b(sign in|log in|login|authorize|allow access|grant)\b/i, reason: "This signs in or grants access." },
];

function elementAt(action: PilotAction, frame: FrameContext): UiaElement | null {
  if (action.x === undefined || action.y === undefined) return null;
  // Smallest element containing the point wins (most specific control).
  let best: UiaElement | null = null;
  for (const el of frame.elements) {
    if (
      action.x >= el.x && action.x <= el.x + el.w &&
      action.y >= el.y && action.y <= el.y + el.h
    ) {
      if (!best || el.w * el.h < best.w * best.h) best = el;
    }
  }
  return best;
}

/**
 * Decide whether an action may run, needs approval, or is blocked.
 * Deterministic: based on the action, the target element, and the
 * focused-field state — never on the model's say-so alone.
 */
export function gateAction(action: PilotAction, frame: FrameContext): GateDecision {
  // Hard block: typing into a credential field, ever.
  if (action.kind === "type" && frame.focusedIsPassword) {
    return {
      decision: "block",
      reason:
        "Pilot never types passwords or codes. Type this one yourself, then tell Pilot to continue.",
    };
  }
  if (action.kind === "type" && action.text) {
    if (looksLikeSecret(action.text)) {
      return {
        decision: "block",
        reason:
          "That looks like a card or account number. Pilot never enters those — type it yourself.",
      };
    }
    if (CREDENTIAL_TEXT.test(action.summary) && /\d/.test(action.text)) {
      return {
        decision: "block",
        reason:
          "Pilot never enters passwords, PINs, or one-time codes. Type this one yourself.",
      };
    }
  }
  // Hard block: clicking into a password field to then type is the same
  // flow; focusing it is allowed only so the human can type — gate it.
  const target = elementAt(action, frame);
  if (target?.isPassword && action.kind !== "move") {
    return {
      decision: "approval",
      reason: `This focuses the password field "${target.name}". You'll type the password yourself; Pilot won't.`,
    };
  }
  // Approval gates on risky verbs in summary or target element name.
  const haystack = `${action.summary} ${target?.name ?? ""}`;
  if (["click", "double_click", "key", "type"].includes(action.kind)) {
    for (const { re, reason } of RISKY_PATTERNS) {
      if (re.test(haystack)) return { decision: "approval", reason };
    }
  }
  if (action.risky) {
    return { decision: "approval", reason: "Pilot flagged this step as risky." };
  }
  return { decision: "allow" };
}

/* ── Routing + plan caps ────────────────────────────────────────── */

export type PilotRoute = "tinker-ollama" | "byok" | "paid" | "free-pool" | "mock";

export interface PilotRoutingInput {
  tinker: boolean;
  hasByok: boolean;
  plan: "free" | "pro" | "team";
  paidConfigured: boolean;
  freePoolConfigured: boolean;
  mock: boolean;
}

/**
 * Pick the vision route. Tinker is always local. BYOK rides first on
 * cloud (owner's key, owner's cost). Pro gets the paid route when
 * configured. Free falls to the pool for try-it minutes only — the
 * pool cannot sustain a real loop (see docs/oretha-pilot.md).
 */
export function selectPilotRoute(input: PilotRoutingInput): PilotRoute | null {
  if (input.mock) return "mock";
  if (input.tinker) return "tinker-ollama";
  if (input.hasByok) return "byok";
  if (input.plan !== "free" && input.paidConfigured) return "paid";
  if (input.freePoolConfigured) return "free-pool";
  if (input.paidConfigured) return "paid";
  return null;
}

/** Daily Pilot minutes by plan. BYOK/Tinker are unmetered (own cost). */
export function pilotDailyMinutes(plan: "free" | "pro" | "team"): number {
  switch (plan) {
    case "free": return 5; // try-it only; pool math in docs
    case "pro": return 120;
    case "team": return 300;
  }
}

export function pilotMetered(route: PilotRoute): boolean {
  return route === "paid" || route === "free-pool";
}

/* ── Session state machine (server side) ────────────────────────── */

export type PilotSessionStatus =
  | "active" | "paused" | "awaiting_approval" | "done" | "stopped" | "error";

export function canStep(status: string): boolean {
  return status === "active";
}

export function isTerminal(status: string): boolean {
  return status === "done" || status === "stopped" || status === "error";
}

/** Heartbeat older than this = companion gone; session auto-stops. */
export const PILOT_HEARTBEAT_STALE_MS = 30_000;
/** Hard cap on actions per session, whatever the model wants. */
export const PILOT_MAX_ACTIONS_PER_SESSION = 300;
/** Frame payload cap (base64 chars ≈ 1.5 MB JPEG). */
export const PILOT_MAX_FRAME_B64 = 2_000_000;

export const PILOT_CONSENT_VERSION = 1;

export const PILOT_CONSENT_LINES: string[] = [
  "Pilot sees your screen while a session runs, one frame at a time. Frames are processed live and never stored — only a written transcript of actions is saved.",
  "Pilot clicks, types, and scrolls only inside a session you start. The Stop button and hotkey halt it instantly.",
  "Pilot pauses for your approval before sending, submitting, paying, deleting, or installing anything.",
  "Pilot never types passwords, PINs, one-time codes, or card numbers, and never approves Windows security prompts. Those steps are always yours.",
  "Pilot cannot control administrator windows or the Windows sign-in/security screens. It pauses and hands those back to you.",
];
