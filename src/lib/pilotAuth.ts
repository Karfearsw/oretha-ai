/* Pilot actor auth: signed-in web session OR paired desktop device
 * token (Bearer). The companion never holds the web session cookie;
 * it holds only its own revocable device token. */

import { getSessionUser } from "@/lib/auth";
import { authenticateDevice, PilotError } from "@/lib/pilotServer";

export interface PilotActor {
  userId: string;
  deviceId: string | null;
}

export async function resolvePilotActor(req: Request): Promise<PilotActor> {
  const auth = req.headers.get("authorization") ?? "";
  if (auth.startsWith("Bearer ")) {
    const device = await authenticateDevice(auth.slice(7).trim());
    if (!device) {
      throw new PilotError(401, "bad_device_token", "This PC is not paired anymore. Pair it again from Oretha.");
    }
    return { userId: device.userId, deviceId: device.id };
  }
  const session = await getSessionUser();
  if (!session) throw new PilotError(401, "unauthorized", "Sign in first.");
  return { userId: session.id, deviceId: null };
}

export function pilotErrorResponse(err: unknown): Response {
  if (err instanceof PilotError) {
    return Response.json(
      { error: err.code, message: err.message },
      { status: err.status },
    );
  }
  const message =
    err instanceof Error ? err.message : "Pilot hit an unexpected error.";
  // Missing-table pre-migration: plain language, no stack traces.
  if (/no such table|does not exist/i.test(message)) {
    return Response.json(
      {
        error: "setup_pending",
        message:
          "Setup is still finishing on our side — give it a minute, then try again. Nothing you saved is lost.",
      },
      { status: 503 },
    );
  }
  return Response.json({ error: "pilot_error", message }, { status: 500 });
}
