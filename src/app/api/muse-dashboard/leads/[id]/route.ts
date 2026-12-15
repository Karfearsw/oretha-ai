import { NextResponse } from "next/server";
import {
  isMissingSchemaError,
  setupFinishingResponse,
} from "@/lib/setupState";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { LEAD_STATUSES, cleanText, dollarsToCents } from "@/lib/museDashboard";

/* PATCH /api/muse-dashboard/leads/[id] — update own lead.
 * Ownership is inside the where clause: another user's lead id reads
 * as not found, never as forbidden-with-details. */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }
  const { id } = await params;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const data: Record<string, string | number | null> = {};

    if ("name" in body) {
      const name = cleanText(body.name, 120);
      if (!name) return NextResponse.json({ error: "Lead needs a name." }, { status: 400 });
      data.name = name;
    }
    if ("type" in body) data.type = cleanText(body.type, 60) || "general";
    if ("status" in body) {
      const status = typeof body.status === "string" ? body.status : "";
      if (!(LEAD_STATUSES as readonly string[]).includes(status)) {
        return NextResponse.json({ error: "Unknown lead status." }, { status: 400 });
      }
      data.status = status;
    }
    if ("value" in body) {
      if (body.value === null || body.value === "") {
        data.valueCents = null;
      } else {
        const cents = dollarsToCents(body.value);
        if (cents === null) {
          return NextResponse.json({ error: "Value must be a dollar amount." }, { status: 400 });
        }
        data.valueCents = cents;
      }
    }
    if ("notes" in body) data.notes = cleanText(body.notes, 1000) ?? "";

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
    }

    const result = await prisma.museLead.updateMany({
      where: { id, userId: user.id },
      data,
    });
    if (result.count === 0) {
      return NextResponse.json({ error: "Lead not found." }, { status: 404 });
    }
    const lead = await prisma.museLead.findFirst({
      where: { id, userId: user.id },
    });
    return NextResponse.json({
      ok: true,
      lead: lead
        ? {
            id: lead.id,
            name: lead.name,
            type: lead.type,
            status: lead.status,
            valueCents: lead.valueCents,
            notes: lead.notes,
          }
        : null,
    });
  } catch (err) {
    if (isMissingSchemaError(err)) return setupFinishingResponse();
    console.error("muse dashboard lead update failed:", err);
    return NextResponse.json({ error: "Couldn't update that lead." }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }
  const { id } = await params;
  let result;
  try {
    result = await prisma.museLead.deleteMany({
      where: { id, userId: user.id },
    });
  } catch (err) {
    if (isMissingSchemaError(err)) return setupFinishingResponse();
    throw err;
  }
  if (result.count === 0) {
    return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
