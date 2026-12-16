import { NextResponse } from "next/server";
import { resolvePilotActor, pilotErrorResponse } from "@/lib/pilotAuth";
import { createPairingCode, redeemPairingCode } from "@/lib/pilotServer";

/* /api/pilot/device
 * POST {op:"pairing-code"}            — signed-in user gets a code
 * POST {op:"redeem", code, name}      — companion exchanges it for a
 *                                       revocable device token (once) */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      op?: string;
      code?: string;
      name?: string;
    };
    if (body.op === "redeem") {
      const { deviceId, token } = await redeemPairingCode(
        body.code ?? "",
        body.name ?? "Windows PC",
      );
      return NextResponse.json({ deviceId, token });
    }
    const actor = await resolvePilotActor(req);
    if (body.op === "pairing-code") {
      return NextResponse.json({
        code: createPairingCode(actor.userId),
        expiresInMinutes: 10,
      });
    }
    return NextResponse.json(
      { error: "bad_op", message: "Unknown device operation." },
      { status: 400 },
    );
  } catch (err) {
    return pilotErrorResponse(err);
  }
}
