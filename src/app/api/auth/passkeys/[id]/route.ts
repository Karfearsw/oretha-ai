import { NextResponse } from "next/server";
import {
  isMissingSchemaError,
  setupFinishingResponse,
} from "@/lib/setupState";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";

/** Remove one of the signed-in user's own passkeys. */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }
  const { id } = await params;
  // Ownership is part of the delete itself — another user's passkey id
  // simply matches nothing.
  let deleted;
  try {
    deleted = await prisma.passkeyCredential.deleteMany({
      where: { id, userId: session.id },
    });
  } catch (err) {
    if (isMissingSchemaError(err)) return setupFinishingResponse();
    throw err;
  }
  if (deleted.count === 0) {
    return NextResponse.json(
      { error: "That passkey isn't on your account." },
      { status: 404 },
    );
  }
  return NextResponse.json({ ok: true });
}
