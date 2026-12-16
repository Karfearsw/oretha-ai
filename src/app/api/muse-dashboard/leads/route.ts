import { NextResponse } from "next/server";
import {
  isMissingSchemaError,
  setupFinishingResponse,
} from "@/lib/setupState";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { LEAD_STATUSES, cleanText, dollarsToCents } from "@/lib/museDashboard";

/* POST /api/muse-dashboard/leads — add a lead to the board.
 * Body: { name, type?, status?, value? (dollars), notes? } */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const name = cleanText(body.name, 120);
    if (!name) {
      return NextResponse.json({ error: "Lead needs a name." }, { status: 400 });
    }
    const type = cleanText(body.type, 60) || "general";
    const statusRaw = typeof body.status === "string" ? body.status : "new";
    if (!(LEAD_STATUSES as readonly string[]).includes(statusRaw)) {
      return NextResponse.json({ error: "Unknown lead status." }, { status: 400 });
    }
    let valueCents: number | null = null;
    if (body.value !== undefined && body.value !== null && body.value !== "") {
      valueCents = dollarsToCents(body.value);
      if (valueCents === null) {
        return NextResponse.json({ error: "Value must be a dollar amount." }, { status: 400 });
      }
    }
    const notes = cleanText(body.notes, 1000) ?? "";

    const count = await prisma.museLead.count({ where: { userId: user.id } });
    const lead = await prisma.museLead.create({
      data: {
        userId: user.id,
        name,
        type,
        status: statusRaw,
        valueCents,
        notes,
        sortOrder: count,
      },
    });

    return NextResponse.json({
      ok: true,
      lead: {
        id: lead.id,
        name: lead.name,
        type: lead.type,
        status: lead.status,
        valueCents: lead.valueCents,
        notes: lead.notes,
      },
    });
  } catch (err) {
    if (isMissingSchemaError(err)) return setupFinishingResponse();
    console.error("muse dashboard lead create failed:", err);
    return NextResponse.json({ error: "Couldn't add that lead." }, { status: 500 });
  }
}
