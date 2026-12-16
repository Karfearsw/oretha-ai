import { NextResponse } from "next/server";
import {
  isMissingSchemaError,
  setupFinishingResponse,
} from "@/lib/setupState";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import {
  ENTRY_KINDS,
  cleanText,
  dollarsToCents,
  isValidDateKey,
  localDateKey,
} from "@/lib/museDashboard";

/* POST /api/muse-dashboard/entries — add a Hit, Miss, or Profit entry.
 * Profit requires an amount; it only counts toward profit totals when
 * bankVerified is true. Coins never enter this ledger. */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const kind = typeof body.kind === "string" ? body.kind : "";
    if (!(ENTRY_KINDS as readonly string[]).includes(kind)) {
      return NextResponse.json(
        { error: "Kind must be hit, miss, or profit." },
        { status: 400 },
      );
    }
    const date = isValidDateKey(body.date) ? body.date : localDateKey();
    const note = cleanText(body.note, 280) ?? "";

    let amountCents: number | null = null;
    let bankVerified = false;
    if (kind === "profit") {
      amountCents = dollarsToCents(body.amount);
      if (amountCents === null || amountCents <= 0) {
        return NextResponse.json(
          { error: "Profit needs an amount above $0." },
          { status: 400 },
        );
      }
      bankVerified = body.bankVerified === true;
    } else if (!note) {
      return NextResponse.json(
        { error: "Add a short note for this entry." },
        { status: 400 },
      );
    }

    const entry = await prisma.museDayEntry.create({
      data: { userId: user.id, date, kind, note, amountCents, bankVerified },
    });

    return NextResponse.json({
      ok: true,
      entry: {
        id: entry.id,
        date: entry.date,
        kind: entry.kind,
        note: entry.note,
        amountCents: entry.amountCents,
        bankVerified: entry.bankVerified,
      },
    });
  } catch (err) {
    if (isMissingSchemaError(err)) return setupFinishingResponse();
    console.error("muse dashboard entry failed:", err);
    return NextResponse.json({ error: "Couldn't save that entry." }, { status: 500 });
  }
}

/* DELETE /api/muse-dashboard/entries?id=... — remove own entry. */
export async function DELETE(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }
  const id = new URL(req.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing entry id." }, { status: 400 });
  }
  let result;
  try {
    result = await prisma.museDayEntry.deleteMany({
      where: { id, userId: user.id },
    });
  } catch (err) {
    if (isMissingSchemaError(err)) return setupFinishingResponse();
    throw err;
  }
  if (result.count === 0) {
    return NextResponse.json({ error: "Entry not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
