import { NextResponse } from "next/server";
import {
  isMissingSchemaError,
  setupFinishingResponse,
} from "@/lib/setupState";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { MUSE_DESK_KEYS, cleanText } from "@/lib/museDashboard";

/* PUT /api/muse-dashboard/desks — save one desk's focus + notes.
 * Body: { deskKey, focus?, notes? } */
export async function PUT(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const deskKey = typeof body.deskKey === "string" ? body.deskKey : "";
    if (!(MUSE_DESK_KEYS as readonly string[]).includes(deskKey)) {
      return NextResponse.json({ error: "Unknown desk." }, { status: 400 });
    }
    const focus = cleanText(body.focus, 280);
    const notes = cleanText(body.notes, 4000);
    if (focus === null && notes === null) {
      return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
    }

    const desk = await prisma.museDeskState.upsert({
      where: { userId_deskKey: { userId: user.id, deskKey } },
      create: {
        userId: user.id,
        deskKey,
        focus: focus ?? "",
        notes: notes ?? "",
      },
      update: {
        ...(focus !== null ? { focus } : {}),
        ...(notes !== null ? { notes } : {}),
      },
    });

    return NextResponse.json({
      ok: true,
      desk: { key: desk.deskKey, focus: desk.focus, notes: desk.notes },
    });
  } catch (err) {
    if (isMissingSchemaError(err)) return setupFinishingResponse();
    console.error("muse dashboard desk save failed:", err);
    return NextResponse.json({ error: "Couldn't save that desk." }, { status: 500 });
  }
}
