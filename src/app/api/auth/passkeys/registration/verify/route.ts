import { NextResponse } from "next/server";
import {
  isMissingSchemaError,
  setupFinishingResponse,
} from "@/lib/setupState";
import { verifyRegistrationResponse } from "@simplewebauthn/server";
import type { RegistrationResponseJSON } from "@simplewebauthn/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import {
  consumeChallenge,
  encodePublicKey,
  getRpConfig,
  publicPasskey,
  sanitizePasskeyName,
} from "@/lib/passkeys";

/** Finish adding a passkey: verify the device response and store it. */
export async function POST(req: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }
  try {
    const body = await req.json().catch(() => null);
    const response = body?.response as RegistrationResponseJSON | undefined;
    if (!response || typeof response.id !== "string") {
      return NextResponse.json(
        { error: "That passkey response didn't come through. Try again." },
        { status: 400 },
      );
    }

    const challenge = await consumeChallenge(
      "registration",
      session.id,
      response,
    );
    if (!challenge) {
      return NextResponse.json(
        { error: "That attempt expired. Start again." },
        { status: 400 },
      );
    }

    const { rpID, origins } = getRpConfig(req);
    const verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: origins,
      expectedRPID: rpID,
      requireUserVerification: true,
    });
    if (!verification.verified) {
      return NextResponse.json(
        { error: "Your device couldn't confirm that passkey. Try again." },
        { status: 400 },
      );
    }

    const { credential, credentialDeviceType, credentialBackedUp } =
      verification.registrationInfo;

    const already = await prisma.passkeyCredential.findUnique({
      where: { credentialId: credential.id },
      select: { id: true },
    });
    if (already) {
      return NextResponse.json(
        { error: "That passkey is already added." },
        { status: 409 },
      );
    }

    const row = await prisma.passkeyCredential.create({
      data: {
        userId: session.id,
        credentialId: credential.id,
        publicKey: encodePublicKey(credential.publicKey),
        counter: BigInt(credential.counter),
        transports: JSON.stringify(credential.transports ?? []),
        deviceType: credentialDeviceType,
        backedUp: credentialBackedUp,
        name: sanitizePasskeyName(body?.name),
      },
      select: {
        id: true,
        name: true,
        deviceType: true,
        backedUp: true,
        createdAt: true,
        lastUsedAt: true,
      },
    });
    return NextResponse.json({ passkey: publicPasskey(row) }, { status: 201 });
  } catch (err) {
    if (isMissingSchemaError(err)) return setupFinishingResponse();
    console.error(
      "passkey registration verify failed:",
      err instanceof Error ? err.message : "unknown error",
    );
    return NextResponse.json(
      { error: "Couldn't add that passkey. Try again." },
      { status: 400 },
    );
  }
}
