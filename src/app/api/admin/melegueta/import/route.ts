import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  REDTEAM_SCAN_STATUSES,
  REDTEAM_SOURCES,
  isOneOf,
  parseFindingInput,
  sanitizeEvidence,
} from "@/lib/redteam";

/* POST /api/admin/melegueta/import — scanner results in.
 * Called by redteam/import-results.mjs (Promptfoo) and the manual
 * garak/Augustus import path in docs/melegueta.md. Auth is a shared
 * secret header (MELEGUETA_IMPORT_SECRET env, never committed),
 * compared in constant time. Secret unset or mismatched → 404, so
 * the endpoint is invisible when not configured. Body:
 * { scan: {tool, status?, summary?, totalCount?, passedCount?,
 *          failedCount?, startedAt?, finishedAt?},
 *   findings: [finding, …] }  (findings sanitized + capped) */

export const dynamic = "force-dynamic";

const MAX_FINDINGS_PER_IMPORT = 200;

function secretOk(req: Request): boolean {
  const expected = process.env.MELEGUETA_IMPORT_SECRET ?? "";
  const provided = req.headers.get("x-melegueta-import-secret") ?? "";
  if (!expected || !provided) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  return a.length === b.length && timingSafeEqual(a, b);
}

function intOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.floor(value))
    : fallback;
}

function dateOr(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function POST(req: Request) {
  if (!secretOk(req))
    return NextResponse.json({ error: "not_found" }, { status: 404 });

  const body = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const scan = (body.scan ?? {}) as Record<string, unknown>;
  if (!isOneOf(scan.tool, REDTEAM_SOURCES))
    return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const rawFindings = Array.isArray(body.findings) ? body.findings : [];
  if (rawFindings.length > MAX_FINDINGS_PER_IMPORT)
    return NextResponse.json({ error: "too_many_findings" }, { status: 400 });

  const findings = rawFindings
    .map((f) => parseFindingInput(f))
    .filter((f): f is NonNullable<typeof f> => f !== null)
    .map((f) => ({ ...f, source: scan.tool as typeof f.source, retestOfId: null }));

  const startedAt = dateOr(scan.startedAt) ?? new Date();
  const finishedAt = dateOr(scan.finishedAt) ?? new Date();

  const run = await prisma.redTeamScanRun.create({
    data: {
      tool: scan.tool,
      status: isOneOf(scan.status, REDTEAM_SCAN_STATUSES)
        ? scan.status
        : "completed",
      summary: sanitizeEvidence(scan.summary).slice(0, 500),
      totalCount: intOr(scan.totalCount, findings.length),
      passedCount: intOr(scan.passedCount, 0),
      failedCount: intOr(scan.failedCount, findings.length),
      startedAt,
      finishedAt,
      findings: { create: findings },
    },
    include: { findings: { select: { id: true } } },
  });

  return NextResponse.json(
    { scanRunId: run.id, imported: run.findings.length },
    { status: 201 },
  );
}
