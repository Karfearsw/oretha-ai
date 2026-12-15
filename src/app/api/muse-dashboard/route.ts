import { NextResponse } from "next/server";
import {
  isMissingSchemaError,
  setupFinishingResponse,
} from "@/lib/setupState";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { ensureProfile, getDashboardState } from "@/lib/museDashboardServer";
import {
  GARDEN_PHASES,
  MUSE_AREA_KEYS,
  SETUP_QUESTIONS,
  clampScore,
  cleanText,
  isValidDateKey,
  localDateKey,
  type SetupAnswers,
} from "@/lib/museDashboard";

/* Muse Dashboard API. Every handler derives the user from the session
 * cookie; a userId in the request body is never read. */

function unauthorized() {
  return NextResponse.json({ error: "Not signed in." }, { status: 401 });
}
function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

function defaultRange() {
  const now = new Date();
  const from = localDateKey(new Date(now.getFullYear(), now.getMonth(), 1));
  const to = localDateKey(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  return { from, to };
}

/* GET /api/muse-dashboard?from=YYYY-MM-DD&to=YYYY-MM-DD */
export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const url = new URL(req.url);
  const fromParam = url.searchParams.get("from");
  const toParam = url.searchParams.get("to");
  const fallback = defaultRange();
  const from = isValidDateKey(fromParam) ? fromParam : fallback.from;
  const to = isValidDateKey(toParam) ? toParam : fallback.to;
  if (from > to) return badRequest("Start date must be before end date.");

  try {
    const state = await getDashboardState(user.id, { from, to });
    return NextResponse.json(state);
  } catch (err) {
    if (isMissingSchemaError(err)) return setupFinishingResponse();
    console.error("muse dashboard load failed:", err);
    return NextResponse.json(
      { error: "Couldn't load your dashboard." },
      { status: 500 },
    );
  }
}

/* POST /api/muse-dashboard — save the 7-question setup (or a skip). */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  try {
    const body = (await req.json()) as Record<string, unknown>;
    await ensureProfile(user.id);

    if (body.skipped === true) {
      await prisma.museDashboardProfile.update({
        where: { userId: user.id },
        data: { setupSkippedAt: new Date() },
      });
      return NextResponse.json({ ok: true, skipped: true });
    }

    const rawAnswers =
      body.answers && typeof body.answers === "object" && !Array.isArray(body.answers)
        ? (body.answers as Record<string, unknown>)
        : {};
    const answers: SetupAnswers = {};
    for (const q of SETUP_QUESTIONS) {
      const value = cleanText(rawAnswers[q.key], 280);
      if (value) answers[q.key] = value;
    }

    const phaseRaw = typeof answers.gardenPhase === "string"
      ? answers.gardenPhase.trim().toUpperCase()
      : "";
    const gardenPhase = (GARDEN_PHASES as readonly string[]).includes(phaseRaw)
      ? phaseRaw
      : undefined;

    await prisma.$transaction(async (tx) => {
      await tx.museDashboardProfile.update({
        where: { userId: user.id },
        data: {
          setupAnswers: JSON.stringify(answers),
          setupCompletedAt: new Date(),
          setupSkippedAt: null,
          ...(gardenPhase ? { gardenPhase } : {}),
          seasonStartedOn: localDateKey(),
        },
      });
      // The non-negotiable becomes the first standing rule, once.
      if (answers.nonNegotiable) {
        const existing = await tx.museStandingRule.findFirst({
          where: { userId: user.id, text: answers.nonNegotiable },
        });
        if (!existing) {
          const count = await tx.museStandingRule.count({
            where: { userId: user.id },
          });
          await tx.museStandingRule.create({
            data: {
              userId: user.id,
              text: answers.nonNegotiable,
              sortOrder: count,
            },
          });
        }
      }
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (isMissingSchemaError(err)) return setupFinishingResponse();
    console.error("muse dashboard setup failed:", err);
    return NextResponse.json(
      { error: "Couldn't save your setup." },
      { status: 500 },
    );
  }
}

/* PATCH /api/muse-dashboard — area scores and/or garden phase.
 * Body: { scores?: { wealth: 0–100, ... }, date?: YYYY-MM-DD,
 *         gardenPhase?: "WATER" | "ROOTS" | "BLOOM" | "HARVEST" } */
export async function PATCH(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const date = isValidDateKey(body.date) ? body.date : localDateKey();
    let changed = false;

    if (body.scores && typeof body.scores === "object" && !Array.isArray(body.scores)) {
      const raw = body.scores as Record<string, unknown>;
      const writes = [];
      for (const area of MUSE_AREA_KEYS) {
        if (!(area in raw)) continue;
        const score = clampScore(raw[area]);
        if (score === null) return badRequest(`Score for ${area} must be 0–100.`);
        writes.push(
          prisma.museAreaScore.upsert({
            where: { userId_area_date: { userId: user.id, area, date } },
            create: { userId: user.id, area, score, date },
            update: { score },
          }),
        );
      }
      if (writes.length > 0) {
        await prisma.$transaction(writes);
        changed = true;
      }
    }

    if (typeof body.gardenPhase === "string") {
      const phase = body.gardenPhase.trim().toUpperCase();
      if (!(GARDEN_PHASES as readonly string[]).includes(phase)) {
        return badRequest("Garden phase must be WATER, ROOTS, BLOOM, or HARVEST.");
      }
      await ensureProfile(user.id);
      await prisma.museDashboardProfile.update({
        where: { userId: user.id },
        data: { gardenPhase: phase },
      });
      changed = true;
    }

    if (!changed) return badRequest("Nothing to update.");
    return NextResponse.json({ ok: true, date });
  } catch (err) {
    if (isMissingSchemaError(err)) return setupFinishingResponse();
    console.error("muse dashboard patch failed:", err);
    return NextResponse.json(
      { error: "Couldn't save that." },
      { status: 500 },
    );
  }
}

/* PUT /api/muse-dashboard — replace standing rules (ordered list).
 * Body: { rules: string[] } */
export async function PUT(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  try {
    const body = (await req.json()) as Record<string, unknown>;
    if (!Array.isArray(body.rules)) return badRequest("Rules must be a list.");
    const rules = body.rules
      .map((r) => cleanText(r, 280))
      .filter((r): r is string => Boolean(r))
      .slice(0, 50);

    await prisma.$transaction([
      prisma.museStandingRule.deleteMany({ where: { userId: user.id } }),
      ...rules.map((text, i) =>
        prisma.museStandingRule.create({
          data: { userId: user.id, text, sortOrder: i },
        }),
      ),
    ]);

    return NextResponse.json({ ok: true, count: rules.length });
  } catch (err) {
    if (isMissingSchemaError(err)) return setupFinishingResponse();
    console.error("muse dashboard rules failed:", err);
    return NextResponse.json(
      { error: "Couldn't save your rules." },
      { status: 500 },
    );
  }
}
