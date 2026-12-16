import { NextResponse } from "next/server";
import {
  isMissingSchemaError,
  setupFinishingResponse,
} from "@/lib/setupState";
import { verifyAuthenticationResponse } from "@simplewebauthn/server";
import type { AuthenticationResponseJSON } from "@simplewebauthn/server";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";
import {
  consumeChallenge,
  decodePublicKey,
  getRpConfig,
  parseTransports,
} from "@/lib/passkeys";

/**
 * Finish passkey sign-in. On success this issues the exact same
 * session cookie as password login (createSession) — no parallel
 * session system.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const response = body?.response as AuthenticationResponseJSON | undefined;
    if (!response || typeof response.id !== "string") {
      return NextResponse.json(
        { error: "That passkey response didn't come through. Try again." },
        { status: 400 },
      );
    }

    const challenge = await consumeChallenge("authentication", null, response);
    if (!challenge) {
      return NextResponse.json(
        { error: "That attempt expired. Try again." },
        { status: 400 },
      );
    }

    const stored = await prisma.passkeyCredential.findUnique({
      where: { credentialId: response.id },
      include: {
        user: { select: { id: true, email: true, name: true } },
      },
    });
    if (!stored) {
      return NextResponse.json(
        {
          error:
            "That passkey isn't connected to an Oretha account. Sign in with your password, then add it in Settings.",
        },
        { status: 401 },
      );
    }

    // If the device tells us which account the passkey belongs to, it
    // must be the account this credential is registered to.
    const userHandle = response.response?.userHandle;
    if (userHandle) {
      const handleUserId = Buffer.from(userHandle, "base64url").toString(
        "utf8",
      );
      if (handleUserId !== stored.userId) {
        return NextResponse.json(
          { error: "That passkey didn't match its account. Try again." },
          { status: 401 },
        );
      }
    }

    const { rpID, origins } = getRpConfig(req);
    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: origins,
      expectedRPID: rpID,
      credential: {
        id: stored.credentialId,
        publicKey: decodePublicKey(stored.publicKey),
        counter: Number(stored.counter),
        transports: parseTransports(stored.transports),
      },
      requireUserVerification: true,
    });
    if (!verification.verified) {
      return NextResponse.json(
        { error: "Your device couldn't confirm that passkey. Try again." },
        { status: 401 },
      );
    }

    const { newCounter, credentialDeviceType, credentialBackedUp } =
      verification.authenticationInfo;

    // Counter regression can mean a cloned credential. Many passkeys
    // always report 0 — only judge when both sides actually count.
    if (stored.counter > BigInt(0) && newCounter > 0 && BigInt(newCounter) <= stored.counter) {
      console.error("passkey counter regression for credential", stored.id);
      return NextResponse.json(
        { error: "That passkey didn't check out. Sign in with your password." },
        { status: 401 },
      );
    }

    await prisma.passkeyCredential.update({
      where: { id: stored.id },
      data: {
        counter: BigInt(newCounter),
        deviceType: credentialDeviceType,
        backedUp: credentialBackedUp,
        lastUsedAt: new Date(),
      },
    });

    await createSession(stored.user.id);
    return NextResponse.json({ user: stored.user });
  } catch (err) {
    if (isMissingSchemaError(err)) return setupFinishingResponse();
    console.error(
      "passkey authentication verify failed:",
      err instanceof Error ? err.message : "unknown error",
    );
    return NextResponse.json(
      { error: "Passkey sign-in didn't finish. Try again, or use your password." },
      { status: 401 },
    );
  }
}
