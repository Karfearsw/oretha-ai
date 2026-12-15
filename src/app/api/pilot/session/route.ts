import { NextResponse } from "next/server";
import { resolvePilotActor, pilotErrorResponse } from "@/lib/pilotAuth";
import { createPilotSession } from "@/lib/pilotServer";
import { PILOT_CONSENT_VERSION } from "@/lib/pilot";

/* POST /api/pilot/session — start a Pilot session (consent required). */
export async function POST(req: Request) {
  try {
    const actor = await resolvePilotActor(req);
    const body = (await req.json().catch(() => ({}))) as {
      instruction?: string;
      consentVersion?: number;
      deviceId?: string;
    };
    if (body.consentVersion !== PILOT_CONSENT_VERSION) {
      return NextResponse.json(
        {
          error: "consent_required",
          message: "Review what Pilot can see and do, then confirm to start.",
        },
        { status: 400 },
      );
    }
    const { session, route, model, plan } = await createPilotSession({
      userId: actor.userId,
      deviceId: actor.deviceId ?? body.deviceId ?? null,
      instruction: body.instruction ?? "",
      consentVersion: body.consentVersion,
    });
    return NextResponse.json({
      sessionId: session.id,
      status: session.status,
      route,
      model,
      plan,
    });
  } catch (err) {
    return pilotErrorResponse(err);
  }
}
