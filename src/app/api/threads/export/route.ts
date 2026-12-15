import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import {
  exportFilename,
  parseExportFormat,
  sanitizeIds,
  threadsToExport,
} from "@/lib/threadExport";

/* POST /api/threads/export { ids: string[], format?: "md" | "json" }
 * Bulk export as one downloadable file. Ownership-scoped: only the
 * caller's own threads are ever included. */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as {
    ids?: unknown;
    format?: string;
  } | null;
  const ids = sanitizeIds(body?.ids);
  if (ids.length === 0)
    return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const threads = await prisma.thread.findMany({
    where: { id: { in: ids }, userId: user.id },
    orderBy: { updatedAt: "desc" },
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
  if (threads.length === 0)
    return NextResponse.json({ error: "not_found" }, { status: 404 });

  const { body: fileBody, contentType, extension } = threadsToExport(
    threads,
    parseExportFormat(body?.format),
  );
  return new Response(fileBody, {
    headers: {
      "content-type": contentType,
      "content-disposition": `attachment; filename="${exportFilename(threads, extension)}"`,
      "cache-control": "no-store",
    },
  });
}
