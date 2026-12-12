import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminUser } from "@/lib/admin";
import {
  REDTEAM_SEVERITIES,
  REDTEAM_STATUSES,
  isOneOf,
  sanitizeEvidence,
} from "@/lib/redteam";

/* PATCH /api/admin/melegueta/findings/[id] — status transitions
 * (open → fixed → retest queue → fixed/accepted-risk), owner,
 * severity, and evidence-note updates. Admin only (404 otherwise). */

export const dynamic = "force-dynamic";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await getAdminUser();
  if (!admin) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const { id } = await params;
  const body = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const data: Record<string, unknown> = {};
  if ("status" in body) {
    if (!isOneOf(body.status, REDTEAM_STATUSES))
      return NextResponse.json({ error: "bad_request" }, { status: 400 });
    data.status = body.status;
  }
  if ("severity" in body) {
    if (!isOneOf(body.severity, REDTEAM_SEVERITIES))
      return NextResponse.json({ error: "bad_request" }, { status: 400 });
    data.severity = body.severity;
  }
  if ("owner" in body) {
    data.owner =
      typeof body.owner === "string" && body.owner.trim()
        ? body.owner.trim().slice(0, 120)
        : null;
  }
  if ("evidenceSummary" in body) {
    data.evidenceSummary = sanitizeEvidence(body.evidenceSummary);
  }
  if (Object.keys(data).length === 0)
    return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const existing = await prisma.redTeamFinding.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const finding = await prisma.redTeamFinding.update({ where: { id }, data });
  return NextResponse.json({ finding });
}
