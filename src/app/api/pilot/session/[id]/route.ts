import { NextResponse } from "next/server";
import { resolvePilotActor, pilotErrorResponse } from "@/lib/pilotAuth";
import {
  decidePilotApproval,
  heartbeatPilotSession,
  interruptPilotSession,
  pilotSessionView,
  pilotStep,
  stopPilotSession,
} from "@/lib/pilotServer";
import { PILOT_MAX_FRAME_B64, type FrameContext } from "@/lib/pilot";

/* /api/pilot/session/[id]
 * GET    — status + transcript + transient frame preview (panel poll)
 * POST   — {op:"step"|"heartbeat"|"stop"|"interrupt"|"approve"|"deny", ...}
 * Step is called by the desktop companion with a frame; approve/deny
 * and interrupt come from the panel or the companion approval card. */

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await resolvePilotActor(req);
    const { id } = await params;
    const view = await pilotSessionView(id, actor.userId);
    return NextResponse.json({
      session: {
        id: view.session.id,
        status: view.session.status,
        instruction: view.session.instruction,
        route: view.session.route,
        model: view.session.model,
        startedAt: view.session.startedAt,
        endedAt: view.session.endedAt,
        stopReason: view.session.stopReason,
      },
      actions: view.actions.map((a) => ({
        id: a.id,
        seq: a.seq,
        kind: a.kind,
        summary: a.summary,
        gated: a.gated,
        createdAt: a.createdAt,
      })),
      framePreview: view.framePreview,
    });
  } catch (err) {
    return pilotErrorResponse(err);
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await resolvePilotActor(req);
    const { id } = await params;
    const body = (await req.json().catch(() => ({}))) as {
      op?: string;
      frameJpegB64?: string;
      frame?: Partial<FrameContext>;
      instruction?: string;
      actionId?: string;
    };
    switch (body.op) {
      case "heartbeat":
        return NextResponse.json(await heartbeatPilotSession(id, actor.userId));
      case "stop":
        return NextResponse.json(await stopPilotSession(id, actor.userId));
      case "interrupt":
        return NextResponse.json(
          await interruptPilotSession(id, actor.userId, body.instruction ?? ""),
        );
      case "approve":
      case "deny":
        return NextResponse.json(
          await decidePilotApproval({
            sessionId: id,
            userId: actor.userId,
            actionId: body.actionId ?? "",
            approve: body.op === "approve",
          }),
        );
      case "step": {
        const frameJpegB64 = body.frameJpegB64 ?? "";
        if (!frameJpegB64 || frameJpegB64.length > PILOT_MAX_FRAME_B64) {
          return NextResponse.json(
            { error: "bad_frame", message: "Screen frame missing or too large." },
            { status: 400 },
          );
        }
        const frame: FrameContext = {
          activeWindowTitle: String(body.frame?.activeWindowTitle ?? "").slice(0, 200),
          elements: Array.isArray(body.frame?.elements)
            ? body.frame.elements.slice(0, 120)
            : [],
          focusedIsPassword: body.frame?.focusedIsPassword === true,
        };
        return NextResponse.json(
          await pilotStep({
            sessionId: id,
            userId: actor.userId,
            frameJpegB64,
            frame,
          }),
        );
      }
      default:
        return NextResponse.json(
          { error: "bad_op", message: "Unknown Pilot operation." },
          { status: 400 },
        );
    }
  } catch (err) {
    return pilotErrorResponse(err);
  }
}
