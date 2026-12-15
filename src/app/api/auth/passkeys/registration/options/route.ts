import { NextResponse } from "next/server";
import {
  isMissingSchemaError,
  setupFinishingResponse,
} from "@/lib/setupState";
import { generateRegistrationOptions } from "@simplewebauthn/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import {
  createChallenge,
  getRpConfig,
  parseTransports,
  PASSKEY_RP_NAME,
} from "@/lib/passkeys";

/** Start adding a passkey for the signed-in user. */
export async function POST(req: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }
  try {
    const { rpID } = getRpConfig(req);
    const existing = await prisma.passkeyCredential.findMany({
      where: { userId: session.id },
      select: { credentialId: true, transports: true },
    });
    const challenge = await createChallenge("registration", session.id);
    const options = await generateRegistrationOptions({
      rpName: PASSKEY_RP_NAME,
      rpID,
      userName: session.email,
      userID: new TextEncoder().encode(session.id),
      userDisplayName: session.name,
      challenge,
      timeout: 60_000,
      attestationType: "none",
      excludeCredentials: existing.map((c) => ({
        id: c.credentialId,
        transports: parseTransports(c.transports),
      })),
      authenticatorSelection: {
        // Discoverable credential + Face ID / fingerprint / screen lock,
        // so sign-in later needs no email typed first.
        residentKey: "required",
        userVerification: "required",
      },
    });
    return NextResponse.json({ options });
  } catch (err) {
    if (isMissingSchemaError(err)) return setupFinishingResponse();
    console.error(
      "passkey registration options failed:",
      err instanceof Error ? err.message : "unknown error",
    );
    return NextResponse.json(
      { error: "Couldn't start adding a passkey. Try again." },
      { status: 500 },
    );
  }
}
