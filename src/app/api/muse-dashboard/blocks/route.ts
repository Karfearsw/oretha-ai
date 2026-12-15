import { NextResponse } from "next/server";
import {
  isMissingSchemaError,
  setupFinishingResponse,
} from "@/lib/setupState";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import {
  MUSE_BLOCK_KEYS,
  blockCoins,
  isValidDateKey,
  levelForCoins,
  localDateKey,
} from "@/lib/museDashboard";

/* POST /api/muse-dashboard/blocks — toggle one routine block for a day.
 * Body: { blockKey, completed, date? }. Coins are awarded from the
 * shared block table, never from a client-supplied amount. */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const blockKey = typeof body.blockKey === "string" ? body.blockKey : "";
    if (!(MUSE_BLOCK_KEYS as readonly string[]).includes(blockKey)) {
      return NextResponse.json({ error: "Unknown block." }, { status: 400 });
    }
    if (typeof body.completed !== "boolean") {
      return NextResponse.json(
        { error: "completed must be true or false." },
        { status: 400 },
      );
    }
    const date = isValidDateKey(body.date) ? body.date : localDateKey();
    const coinsAwarded = body.completed ? blockCoins(blockKey) : 0;

    const row = await prisma.museBlockCompletion.upsert({
      where: {
        userId_date_blockKey: { userId: user.id, date, blockKey },
      },
      create: {
        userId: user.id,
        date,
        blockKey,
        completed: body.completed,
        coinsAwarded,
      },
      update: { completed: body.completed, coinsAwarded },
    });

    const agg = await prisma.museBlockCompletion.aggregate({
      where: { userId: user.id, completed: true },
      _sum: { coinsAwarded: true },
    });
    const coins = agg._sum.coinsAwarded ?? 0;

    return NextResponse.json({
      ok: true,
      block: {
        date: row.date,
        blockKey: row.blockKey,
        completed: row.completed,
        coinsAwarded: row.coinsAwarded,
      },
      coins,
      level: levelForCoins(coins),
    });
  } catch (err) {
    if (isMissingSchemaError(err)) return setupFinishingResponse();
    console.error("muse dashboard block toggle failed:", err);
    return NextResponse.json({ error: "Couldn't save that block." }, { status: 500 });
  }
}
