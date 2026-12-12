import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminUser } from "@/lib/admin";
import { parseFindingInput } from "@/lib/redteam";

/* POST /api/admin/melegueta/findings — manual finding entry.
 * Admin allowlist only (404 otherwise). Evidence is sanitized on
 * write; there is no target field by design. */

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const admin = await getAdminUser();
  if (!admin) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const input = parseFindingInput(body);
  if (!input) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  if (input.retestOfId) {
    const parent = await prisma.redTeamFinding.findUnique({
      where: { id: input.retestOfId },
      select: { id: true },
    });
    if (!parent) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const finding = await prisma.redTeamFinding.create({ data: input });
  return NextResponse.json({ finding }, { status: 201 });
}
