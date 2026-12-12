import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { publicPasskey } from "@/lib/passkeys";

/** List the signed-in user's passkeys (no credential material). */
export async function GET() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }
  const rows = await prisma.passkeyCredential.findMany({
    where: { userId: session.id },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      deviceType: true,
      backedUp: true,
      createdAt: true,
      lastUsedAt: true,
    },
  });
  return NextResponse.json({ passkeys: rows.map(publicPasskey) });
}
