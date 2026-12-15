import { NextResponse } from "next/server";
import { resolvePilotActor, pilotErrorResponse } from "@/lib/pilotAuth";
import { pilotStatus } from "@/lib/pilotServer";
import { PILOT_CONSENT_LINES, PILOT_CONSENT_VERSION } from "@/lib/pilot";

/* GET /api/pilot/status — plan, route, minutes, paired devices. */
export async function GET(req: Request) {
  try {
    const actor = await resolvePilotActor(req);
    const status = await pilotStatus(actor.userId);
    return NextResponse.json({
      ...status,
      consentVersion: PILOT_CONSENT_VERSION,
      consentLines: PILOT_CONSENT_LINES,
    });
  } catch (err) {
    return pilotErrorResponse(err);
  }
}
