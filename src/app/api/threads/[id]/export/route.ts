import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import {
  exportFilename,
  parseExportFormat,
  threadsToExport,
} from "@/lib/threadExport";

type Ctx = { params: Promise<{ id: string }> };

/* GET /api/threads/:id/export?format=md|json
 * Single-chat export download. Ownership-checked. */
export async function GET(req: Request, ctx: Ctx) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await ctx.params;
  const thread = await prisma.thread.findFirst({
    where: { id, userId: user.id },
    select: {
      id: true,
      title: true,
      createdAt: true,
      updatedAt: true,
      messages: {
        orderBy: { createdAt: "asc" },
        select: { role: true, content: true, createdAt: true },
      },
    },
  });
  if (!thread)
    return NextResponse.json({ error: "not_found" }, { status: 404 });

  const format = parseExportFormat(new URL(req.url).searchParams.get("format"));
  const { body, contentType, extension } = threadsToExport([thread], format);
  return new Response(body, {
    headers: {
      "content-type": contentType,
      "content-disposition": `attachment; filename="${exportFilename([thread], extension)}"`,
      "cache-control": "no-store",
    },
  });
}
