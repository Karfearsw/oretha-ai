/* ── Oretha Pilot server logic ──────────────────────────────────────
 * Sessions, device pairing, metering, and the step loop. Frames are
 * transient: kept only in a short-TTL in-memory preview cache, never
 * in the database. The persisted record is the action transcript.
 */

import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/prisma";
import { getEntitlement, todayKey } from "@/lib/billing";
import { checkSafetyFloor } from "@/lib/safetyFloor";
import { isTinkerMode } from "@/lib/tinker";
import { userProviderConfig } from "@/lib/userLlm";
import { freePoolConfigs } from "@/lib/freePool";
import { configFor } from "@/lib/llmTypes";
import {
  canStep,
  gateAction,
  isTerminal,
  pilotDailyMinutes,
  pilotMetered,
  selectPilotRoute,
  PILOT_HEARTBEAT_STALE_MS,
  PILOT_MAX_ACTIONS_PER_SESSION,
  type FrameContext,
  type PilotAction,
  type PilotRoute,
} from "@/lib/pilot";
import {
  ollamaBaseUrl,
  ollamaVisionModel,
  pilotMockEnabled,
  pilotVisionStep,
  type PilotVisionConfig,
} from "@/lib/pilotVision";

export class PilotError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/* ── Routing ────────────────────────────────────────────────────── */

function paidVisionConfig(): PilotVisionConfig | null {
  const key = (process.env.PILOT_VISION_API_KEY ?? process.env.LLM_API_KEY ?? "").trim();
  if (!key) return null;
  const provider = (
    process.env.PILOT_VISION_PROVIDER ??
    process.env.LLM_PROVIDER ??
    "gemini"
  ).trim().toLowerCase();
  const cfg = configFor(
    provider,
    key,
    process.env.PILOT_VISION_MODEL ?? process.env.LLM_MODEL,
    process.env.PILOT_VISION_BASE_URL ?? process.env.LLM_BASE_URL,
  );
  return { route: "paid", provider: cfg, model: cfg.model };
}

export async function resolvePilotVision(
  userId: string,
): Promise<{ config: PilotVisionConfig; plan: "free" | "pro" | "team" }> {
  const entitlement = await getEntitlement(userId);
  const plan = entitlement.plan;
  const byok = await userProviderConfig(userId);
  const paid = paidVisionConfig();
  const pool = freePoolConfigs();
  const route = selectPilotRoute({
    tinker: isTinkerMode(),
    hasByok: Boolean(byok),
    plan,
    paidConfigured: Boolean(paid),
    freePoolConfigured: pool.length > 0,
    mock: pilotMockEnabled(),
  });
  if (!route) {
    throw new PilotError(
      503,
      "pilot_not_configured",
      "Pilot needs a vision model. Add your own key in Settings, or wait for the owner to configure one.",
    );
  }
  switch (route) {
    case "mock":
      return { config: { route, model: "mock" }, plan };
    case "tinker-ollama":
      return {
        config: {
          route,
          ollamaBaseUrl: ollamaBaseUrl(),
          model: ollamaVisionModel(),
        },
        plan,
      };
    case "byok": {
      const model =
        process.env.PILOT_VISION_MODEL?.trim() || byok!.model;
      return { config: { route, provider: byok!, model }, plan };
    }
    case "paid":
      return { config: paid!, plan };
    case "free-pool": {
      const cfg = pool[0];
      return {
        config: { route, provider: cfg, model: cfg.model },
        plan,
      };
    }
  }
}

/* ── Metering ───────────────────────────────────────────────────── */

export async function pilotUsageToday(userId: string) {
  const row = await prisma.pilotUsageDay.findUnique({
    where: { userId_day: { userId, day: todayKey() } },
  });
  return {
    secondsUsed: row?.secondsUsed ?? 0,
    actionsUsed: row?.actionsUsed ?? 0,
  };
}

async function assertPilotMinutes(
  userId: string,
  plan: "free" | "pro" | "team",
  route: PilotRoute,
) {
  if (!pilotMetered(route)) return;
  const capSeconds = pilotDailyMinutes(plan) * 60;
  const usage = await pilotUsageToday(userId);
  if (usage.secondsUsed >= capSeconds) {
    throw new PilotError(
      429,
      "pilot_minutes_exhausted",
      plan === "free"
        ? "Today's free Pilot minutes are used up. Add your own key in Settings for unmetered Pilot, or upgrade."
        : "Today's Pilot minutes are used up. They reset at midnight UTC.",
    );
  }
}

async function meterPilotSecond(userId: string, seconds: number) {
  const day = todayKey();
  await prisma.pilotUsageDay.upsert({
    where: { userId_day: { userId, day } },
    create: { userId, day, secondsUsed: seconds, actionsUsed: 1 },
    update: {
      secondsUsed: { increment: seconds },
      actionsUsed: { increment: 1 },
    },
  });
}

/* ── Device pairing ─────────────────────────────────────────────── */

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Pairing codes: short-lived, in-memory, single use. */
const pairingCodes = new Map<
  string,
  { userId: string; expiresAt: number }
>();

export function createPairingCode(userId: string): string {
  const code = randomBytes(4).toString("hex").toUpperCase(); // 8 chars
  pairingCodes.set(code, { userId, expiresAt: Date.now() + 10 * 60_000 });
  return code;
}

export async function redeemPairingCode(code: string, deviceName: string) {
  const entry = pairingCodes.get(code.trim().toUpperCase());
  if (!entry || entry.expiresAt < Date.now()) {
    throw new PilotError(400, "bad_pairing_code", "That pairing code is expired or wrong. Generate a new one in Oretha.");
  }
  pairingCodes.delete(code.trim().toUpperCase());
  const token = randomBytes(32).toString("base64url");
  const device = await prisma.pilotDevice.create({
    data: {
      userId: entry.userId,
      name: deviceName.slice(0, 80) || "Windows PC",
      tokenHash: hashToken(token),
      lastSeenAt: new Date(),
    },
  });
  return { deviceId: device.id, token };
}

export async function authenticateDevice(token: string) {
  if (!token) return null;
  const device = await prisma.pilotDevice.findUnique({
    where: { tokenHash: hashToken(token) },
  });
  if (!device || device.revokedAt) return null;
  // Constant-time sanity on the stored hash (lookup already exact).
  const a = Buffer.from(device.tokenHash);
  const b = Buffer.from(hashToken(token));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  await prisma.pilotDevice.update({
    where: { id: device.id },
    data: { lastSeenAt: new Date() },
  });
  return device;
}

/* ── Transient frame preview (never persisted) ──────────────────── */

const frameCache = new Map<string, { dataUrl: string; ts: number }>();
const FRAME_TTL_MS = 60_000;

export function cacheFramePreview(sessionId: string, jpegB64: string) {
  frameCache.set(sessionId, {
    dataUrl: `data:image/jpeg;base64,${jpegB64}`,
    ts: Date.now(),
  });
}

export function getFramePreview(sessionId: string): string | null {
  const hit = frameCache.get(sessionId);
  if (!hit || Date.now() - hit.ts > FRAME_TTL_MS) {
    frameCache.delete(sessionId);
    return null;
  }
  return hit.dataUrl;
}

/* ── Sessions ───────────────────────────────────────────────────── */

async function appendAction(
  sessionId: string,
  kind: string,
  summary: string,
  detail?: unknown,
  gated = false,
) {
  const count = await prisma.pilotAction.count({ where: { sessionId } });
  return prisma.pilotAction.create({
    data: {
      sessionId,
      seq: count + 1,
      kind,
      summary: summary.slice(0, 500),
      detailJson: detail === undefined ? null : JSON.stringify(detail),
      gated,
    },
  });
}

export async function createPilotSession(opts: {
  userId: string;
  deviceId?: string | null;
  instruction: string;
  consentVersion: number;
}) {
  const instruction = opts.instruction.trim().slice(0, 2000);
  if (!instruction) {
    throw new PilotError(400, "empty_instruction", "Tell Pilot what to do first.");
  }
  const block = checkSafetyFloor(instruction);
  if (block) throw new PilotError(400, "safety_floor", block.response);
  const { config, plan } = await resolvePilotVision(opts.userId);
  await assertPilotMinutes(opts.userId, plan, config.route);
  const session = await prisma.pilotSession.create({
    data: {
      userId: opts.userId,
      deviceId: opts.deviceId ?? null,
      instruction,
      route: config.route,
      model: config.model,
      status: "active",
    },
  });
  await appendAction(session.id, "instruction", instruction);
  return { session, route: config.route, model: config.model, plan };
}

async function loadSession(sessionId: string, userId: string) {
  const session = await prisma.pilotSession.findFirst({
    where: { id: sessionId, userId },
  });
  if (!session) throw new PilotError(404, "not_found", "Pilot session not found.");
  return session;
}

export async function pilotSessionView(sessionId: string, userId: string) {
  const session = await loadSession(sessionId, userId);
  // Stale heartbeat on a live session = companion gone. Auto-stop so
  // the panel never shows a phantom "running" state.
  if (
    !isTerminal(session.status) &&
    Date.now() - session.lastHeartbeatAt.getTime() > PILOT_HEARTBEAT_STALE_MS &&
    Date.now() - session.startedAt.getTime() > PILOT_HEARTBEAT_STALE_MS
  ) {
    await prisma.pilotSession.update({
      where: { id: session.id },
      data: { status: "stopped", endedAt: new Date(), stopReason: "companion_disconnected" },
    });
    session.status = "stopped";
    session.stopReason = "companion_disconnected";
  }
  const actions = await prisma.pilotAction.findMany({
    where: { sessionId },
    orderBy: { seq: "asc" },
    take: 400,
  });
  return { session, actions, framePreview: getFramePreview(sessionId) };
}

export async function heartbeatPilotSession(sessionId: string, userId: string) {
  const session = await loadSession(sessionId, userId);
  await prisma.pilotSession.update({
    where: { id: session.id },
    data: { lastHeartbeatAt: new Date() },
  });
  return { status: session.status };
}

export async function stopPilotSession(
  sessionId: string,
  userId: string,
  reason = "user_stop",
) {
  const session = await loadSession(sessionId, userId);
  if (!isTerminal(session.status)) {
    await prisma.pilotSession.update({
      where: { id: session.id },
      data: { status: "stopped", endedAt: new Date(), stopReason: reason },
    });
    await appendAction(session.id, "stop", "Pilot stopped.");
  }
  frameCache.delete(sessionId);
  return { status: "stopped" };
}

export async function interruptPilotSession(
  sessionId: string,
  userId: string,
  instruction: string,
) {
  const session = await loadSession(sessionId, userId);
  if (isTerminal(session.status)) {
    throw new PilotError(409, "session_over", "That Pilot session already ended. Start a new one.");
  }
  const text = instruction.trim().slice(0, 2000);
  if (!text) throw new PilotError(400, "empty_instruction", "Tell Pilot what to do instead.");
  const block = checkSafetyFloor(text);
  if (block) throw new PilotError(400, "safety_floor", block.response);
  await prisma.pilotSession.update({
    where: { id: session.id },
    data: { instruction: text, status: "active", lastHeartbeatAt: new Date() },
  });
  await appendAction(session.id, "interrupt", `New instruction: ${text}`);
  return { status: "active" };
}

/* ── The step loop ──────────────────────────────────────────────── */

export interface PilotStepResult {
  status: string;
  action?: PilotAction;
  approval?: { actionId: string; reason: string; summary: string };
  message?: string;
}

export async function pilotStep(opts: {
  sessionId: string;
  userId: string;
  frameJpegB64: string;
  frame: FrameContext;
}): Promise<PilotStepResult> {
  const session = await loadSession(opts.sessionId, opts.userId);
  if (!canStep(session.status)) {
    return {
      status: session.status,
      message:
        session.status === "awaiting_approval"
          ? "Waiting for your approval."
          : "Pilot is not running.",
    };
  }
  const actionCount = await prisma.pilotAction.count({
    where: { sessionId: session.id },
  });
  if (actionCount >= PILOT_MAX_ACTIONS_PER_SESSION) {
    await stopPilotSession(session.id, opts.userId, "action_cap");
    return { status: "stopped", message: "Pilot hit the per-session step limit and stopped." };
  }
  const { config, plan } = await resolvePilotVision(opts.userId);
  await assertPilotMinutes(opts.userId, plan, config.route);

  cacheFramePreview(session.id, opts.frameJpegB64);
  const historyRows = await prisma.pilotAction.findMany({
    where: { sessionId: session.id },
    orderBy: { seq: "desc" },
    take: 12,
    select: { kind: true, summary: true },
  });
  const history = historyRows
    .reverse()
    .map((a) => `${a.kind}: ${a.summary}`);

  const started = Date.now();
  const action = await pilotVisionStep(config, {
    instruction: session.instruction,
    history,
    frame: opts.frame,
    frameJpegB64: opts.frameJpegB64,
  });
  if (pilotMetered(config.route)) {
    await meterPilotSecond(
      opts.userId,
      Math.max(1, Math.round((Date.now() - started) / 1000) + 1),
    );
  }
  await prisma.pilotSession.update({
    where: { id: session.id },
    data: { lastHeartbeatAt: new Date(), route: config.route, model: config.model },
  });

  if (action.kind === "done") {
    await appendAction(session.id, "done", action.summary);
    await prisma.pilotSession.update({
      where: { id: session.id },
      data: { status: "done", endedAt: new Date() },
    });
    frameCache.delete(session.id);
    return { status: "done", action };
  }
  if (action.kind === "ask") {
    await appendAction(session.id, "ask", action.summary);
    await prisma.pilotSession.update({
      where: { id: session.id },
      data: { status: "paused" },
    });
    return { status: "paused", action, message: action.summary };
  }

  const gate = gateAction(action, opts.frame);
  if (gate.decision === "block") {
    await appendAction(session.id, "blocked", gate.reason, { action }, true);
    await prisma.pilotSession.update({
      where: { id: session.id },
      data: { status: "paused" },
    });
    return { status: "paused", message: gate.reason };
  }
  if (gate.decision === "approval") {
    const row = await appendAction(
      session.id,
      "approval_requested",
      action.summary,
      { action, reason: gate.reason },
      true,
    );
    await prisma.pilotSession.update({
      where: { id: session.id },
      data: { status: "awaiting_approval" },
    });
    return {
      status: "awaiting_approval",
      approval: { actionId: row.id, reason: gate.reason, summary: action.summary },
    };
  }

  await appendAction(session.id, action.kind, action.summary, { action });
  return { status: "active", action };
}

export async function decidePilotApproval(opts: {
  sessionId: string;
  userId: string;
  actionId: string;
  approve: boolean;
}): Promise<PilotStepResult> {
  const session = await loadSession(opts.sessionId, opts.userId);
  if (session.status !== "awaiting_approval") {
    throw new PilotError(409, "not_awaiting", "Pilot is not waiting for approval.");
  }
  const row = await prisma.pilotAction.findFirst({
    where: { id: opts.actionId, sessionId: session.id, kind: "approval_requested" },
  });
  if (!row?.detailJson) throw new PilotError(404, "not_found", "Approval request not found.");
  const detail = JSON.parse(row.detailJson) as { action: PilotAction };
  if (!opts.approve) {
    await appendAction(session.id, "denied", `You declined: ${row.summary}`, undefined, true);
    await prisma.pilotSession.update({
      where: { id: session.id },
      data: { status: "paused" },
    });
    return { status: "paused", message: "Declined. Pilot is paused — give it a new instruction or stop it." };
  }
  await appendAction(session.id, "approved", `You approved: ${row.summary}`, undefined, true);
  await appendAction(session.id, detail.action.kind, detail.action.summary, {
    action: detail.action,
    approved: true,
  });
  await prisma.pilotSession.update({
    where: { id: session.id },
    data: { status: "active", lastHeartbeatAt: new Date() },
  });
  // The companion executes the approved action, then resumes stepping.
  return { status: "active", action: detail.action };
}

export async function pilotStatus(userId: string) {
  const entitlement = await getEntitlement(userId);
  const usage = await pilotUsageToday(userId);
  const devices = await prisma.pilotDevice.findMany({
    where: { userId, revokedAt: null },
    select: { id: true, name: true, lastSeenAt: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
  let route: PilotRoute | null = null;
  let model: string | null = null;
  try {
    const resolved = await resolvePilotVision(userId);
    route = resolved.config.route;
    model = resolved.config.model;
  } catch {
    route = null;
  }
  return {
    plan: entitlement.plan,
    route,
    model,
    tinker: isTinkerMode(),
    dailyMinutesCap: pilotDailyMinutes(entitlement.plan),
    secondsUsedToday: usage.secondsUsed,
    actionsUsedToday: usage.actionsUsed,
    devices,
  };
}
