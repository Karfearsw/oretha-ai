import { NextResponse } from "next/server";
import {
  isMissingSchemaError,
  setupFinishingResponse,
} from "@/lib/setupState";
import { generateAuthenticationOptions } from "@simplewebauthn/server";
import { createChallenge, getRpConfig } from "@/lib/passkeys";

/**
 * Start passkey sign-in. Discoverable (usernameless) flow: no
 * allowCredentials, so the device offers whichever Oretha passkey it
 * holds and the user never types an email first.
 */
export async function POST(req: Request) {
  try {
    const { rpID } = getRpConfig(req);
    const challenge = await createChallenge("authentication", null);
    const options = await generateAuthenticationOptions({
      rpID,
      challenge,
      timeout: 60_000,
      allowCredentials: [],
      userVerification: "required",
    });
    return NextResponse.json({ options });
  } catch (err) {
    if (isMissingSchemaError(err)) return setupFinishingResponse();
    console.error(
      "passkey authentication options failed:",
      err instanceof Error ? err.message : "unknown error",
    );
    return NextResponse.json(
      { error: "Couldn't start passkey sign-in. Try again." },
      { status: 500 },
    );
  }
}
