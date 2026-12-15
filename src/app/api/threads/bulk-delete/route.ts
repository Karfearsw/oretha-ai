import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { sanitizeIds } from "@/lib/threadExport";

/* POST /api/threads/bulk-delete { ids: string[] }
 * Mass delete. Ownership-scoped in the where clause — ids belonging
 * to anyone else simply don't match. Messages cascade with the
 * thread (Message.thread onDelete: Cascade). */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { ids?: unknown } | null;
  const ids = sanitizeIds(body?.ids);
  if (ids.length === 0)
    return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const result = await prisma.thread.deleteMany({
    where: { id: { in: ids }, userId: user.id },
  });
  return NextResponse.json({ ok: true, deleted: result.count });
}
