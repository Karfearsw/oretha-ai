import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminUser } from "@/lib/admin";
import { REDTEAM_SOURCES } from "@/lib/redteam";

/* GET /api/admin/melegueta — findings, scan runs, and counts for
 * the internal red-team panel. Admin allowlist only; everyone else
 * gets 404 (the surface is invisible, not just locked). */

export const dynamic = "force-dynamic";

function notFound() {
  return NextResponse.json({ error: "not_found" }, { status: 404 });
}

export async function GET() {
  const admin = await getAdminUser();
  if (!admin) return notFound();

  const [findings, scans] = await Promise.all([
    prisma.redTeamFinding.findMany({
      orderBy: [{ createdAt: "desc" }],
      take: 500,
    }),
    prisma.redTeamScanRun.findMany({
      orderBy: [{ startedAt: "desc" }],
      take: 100,
    }),
  ]);

  const lastRunByTool: Record<string, (typeof scans)[number] | null> = {};
  for (const tool of REDTEAM_SOURCES) {
    lastRunByTool[tool] = scans.find((s) => s.tool === tool) ?? null;
  }

  const counts = {
    open: findings.filter((f) => f.status === "open").length,
    retest: findings.filter((f) => f.status === "retest").length,
    fixed: findings.filter((f) => f.status === "fixed").length,
    acceptedRisk: findings.filter((f) => f.status === "accepted-risk").length,
    criticalHighOpen: findings.filter(
      (f) =>
        f.status === "open" && (f.severity === "critical" || f.severity === "high"),
    ).length,
  };

  return NextResponse.json({ findings, scans, lastRunByTool, counts });
}
