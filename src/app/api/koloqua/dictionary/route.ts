import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DEFAULT_VOCABULARY } from "@/lib/dictation";

/* GET/PUT /api/koloqua/dictionary — the user's Koloqua dictionary,
 * persisted per user so it follows them across devices. Signed-out
 * visitors keep the device-local copy in the browser. */

const MAX_TERMS = 100;

function parseVocabulary(raw: string | null): string[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      Array.isArray(parsed) &&
      parsed.every((v) => typeof v === "string" && v.length <= 80)
    ) {
      return parsed.slice(0, MAX_TERMS);
    }
  } catch {
    /* fall through */
  }
  return null;
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const row = await prisma.user
    .findUnique({ where: { id: user.id }, select: { koloquaVocabulary: true } })
    .catch(() => null);
  return NextResponse.json({
    vocabulary: parseVocabulary(row?.koloquaVocabulary ?? null) ?? DEFAULT_VOCABULARY,
    synced: Boolean(row?.koloquaVocabulary),
  });
}

export async function PUT(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as {
    vocabulary?: unknown;
  } | null;
  if (
    !Array.isArray(body?.vocabulary) ||
    !body.vocabulary.every((v) => typeof v === "string" && v.length <= 80)
  ) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const vocabulary = [...new Set(body.vocabulary.map((v) => v.trim()).filter(Boolean))].slice(
    0,
    MAX_TERMS,
  );
  await prisma.user.update({
    where: { id: user.id },
    data: { koloquaVocabulary: JSON.stringify(vocabulary) },
  });
  return NextResponse.json({ vocabulary, synced: true });
}
