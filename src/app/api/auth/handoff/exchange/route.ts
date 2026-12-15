import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";
import {
  consumeHandoffCode,
  handoffExchangeLocked,
  recordHandoffFailure,
} from "@/lib/handoff";

/**
 * Exchange a one-time handoff code for a signed-in session.
 * Called by the desktop app after the system browser returns the
 * code through the oretha:// deep link (or the user pastes it).
 *
 * Unauthenticated by design — the code is the credential. Every
 * failure (unknown, expired, replayed, wrong client, malformed)
 * gets the identical response so the endpoint never reveals
 * whether a code existed, and repeated failures lock the caller
 * bucket. On success this issues the exact same session cookie as
 * password login (createSession) — no parallel session system, and
 * no token in the response body.
 */
const GENERIC_ERROR =
  "That sign-in code didn't work. Go back to your browser and sign in again.";

export async function POST(req: Request) {
  try {
    if (await handoffExchangeLocked(req)) {
      return NextResponse.json(
        {
          error:
            "Too many tries. Wait a few minutes, then sign in again in your browser.",
        },
        { status: 429, headers: { "Cache-Control": "no-store" } },
      );
    }

    const body = await req.json().catch(() => null);
    const userId = await consumeHandoffCode(body?.code, body?.client);
    if (!userId) {
      await recordHandoffFailure(req);
      return NextResponse.json(
        { error: GENERIC_ERROR },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true },
    });
    if (!user) {
      await recordHandoffFailure(req);
      return NextResponse.json(
        { error: GENERIC_ERROR },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    await createSession(user.id);
    return NextResponse.json(
      { user },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error(
      "handoff exchange failed:",
      err instanceof Error ? err.message : "unknown error",
    );
    return NextResponse.json(
      { error: GENERIC_ERROR },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
}
