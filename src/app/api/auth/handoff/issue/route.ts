import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  handoffDeepLink,
  handoffOriginAllowed,
  isHandoffClient,
  issueHandoffCode,
} from "@/lib/handoff";

/**
 * Issue a one-time desktop sign-in code. Called by the
 * /auth/handoff page right after the user signs in in the system
 * browser (passkey or password — either way the standard session
 * cookie is already set, and this endpoint rides it).
 *
 * The raw code is returned exactly once, over HTTPS, with
 * no-store. It is never logged.
 */
export async function POST(req: Request) {
  try {
    if (!handoffOriginAllowed(req)) {
      return NextResponse.json(
        { error: "Couldn't finish signing in to the app. Try again." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Sign in first, then we'll finish connecting the app." },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    const body = await req.json().catch(() => null);
    if (!isHandoffClient(body?.client)) {
      return NextResponse.json(
        { error: "That app isn't supported yet." },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const { code, expiresAt } = await issueHandoffCode(user.id, body.client);
    return NextResponse.json(
      {
        code,
        deepLink: handoffDeepLink(code),
        expiresAt: expiresAt.toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error(
      "handoff issue failed:",
      err instanceof Error ? err.message : "unknown error",
    );
    return NextResponse.json(
      { error: "Couldn't finish signing in to the app. Try again." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
