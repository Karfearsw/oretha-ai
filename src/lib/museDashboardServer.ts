import { prisma } from "@/lib/prisma";
import {
  GARDEN_PHASES,
  MUSE_DESKS,
  levelForCoins,
  localDateKey,
  type SetupAnswers,
} from "@/lib/museDashboard";

/* Server-side state assembly for the Muse Dashboard. Every query is
 * scoped by the session userId passed in — routes never accept a
 * userId from the client. */

export async function ensureProfile(userId: string) {
  return prisma.museDashboardProfile.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });
}

function parseAnswers(raw: string): SetupAnswers {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as SetupAnswers;
    }
  } catch {
    /* corrupted blob reads as empty rather than breaking the dashboard */
  }
  return {};
}

export async function getDashboardState(
  userId: string,
  range: { from: string; to: string },
) {
  const profile = await ensureProfile(userId);
  const today = localDateKey();

  const [scores, blocks, todayBlocks, entries, leads, rules, desks, coinAgg] =
    await Promise.all([
      prisma.museAreaScore.findMany({
        where: { userId, date: { gte: range.from, lte: range.to } },
        orderBy: [{ date: "asc" }, { area: "asc" }],
      }),
      prisma.museBlockCompletion.findMany({
        where: { userId, date: { gte: range.from, lte: range.to } },
        orderBy: [{ date: "asc" }, { blockKey: "asc" }],
      }),
      prisma.museBlockCompletion.findMany({
        where: { userId, date: today },
        orderBy: { blockKey: "asc" },
      }),
      prisma.museDayEntry.findMany({
        where: { userId, date: { gte: range.from, lte: range.to } },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        take: 500,
      }),
      prisma.museLead.findMany({
        where: { userId },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
        take: 200,
      }),
      prisma.museStandingRule.findMany({
        where: { userId },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        take: 100,
      }),
      prisma.museDeskState.findMany({ where: { userId } }),
      prisma.museBlockCompletion.aggregate({
        where: { userId, completed: true },
        _sum: { coinsAwarded: true },
      }),
    ]);

  // Latest score per area (history rows stay available for trends).
  const latestScores: Record<string, { score: number; date: string }> = {};
  for (const row of scores) {
    latestScores[row.area] = { score: row.score, date: row.date };
  }
  // Areas never scored in range may still have an older score.
  const missing = ["wealth", "health", "relationships", "intellect", "spiritual", "emotions"].filter(
    (a) => !latestScores[a],
  );
  if (missing.length > 0) {
    const older = await prisma.museAreaScore.findMany({
      where: { userId, area: { in: missing } },
      orderBy: { date: "desc" },
      take: 60,
    });
    for (const row of older) {
      if (!latestScores[row.area]) {
        latestScores[row.area] = { score: row.score, date: row.date };
      }
    }
  }

  const coins = coinAgg._sum.coinsAwarded ?? 0;
  const deskByKey = new Map(desks.map((d) => [d.deskKey, d]));

  const hits = entries.filter((e) => e.kind === "hit").length;
  const misses = entries.filter((e) => e.kind === "miss").length;
  const verifiedProfitCents = entries
    .filter((e) => e.kind === "profit" && e.bankVerified)
    .reduce((sum, e) => sum + (e.amountCents ?? 0), 0);
  const pendingProfitCents = entries
    .filter((e) => e.kind === "profit" && !e.bankVerified)
    .reduce((sum, e) => sum + (e.amountCents ?? 0), 0);

  return {
    today,
    range,
    profile: {
      setupAnswers: parseAnswers(profile.setupAnswers),
      setupCompletedAt: profile.setupCompletedAt?.toISOString() ?? null,
      setupSkippedAt: profile.setupSkippedAt?.toISOString() ?? null,
      gardenPhase: (GARDEN_PHASES as readonly string[]).includes(profile.gardenPhase)
        ? profile.gardenPhase
        : "WATER",
      seasonStartedOn: profile.seasonStartedOn,
    },
    garden: {
      coins,
      level: levelForCoins(coins),
      todayBlocks: todayBlocks.map((b) => ({
        blockKey: b.blockKey,
        completed: b.completed,
        coinsAwarded: b.coinsAwarded,
      })),
    },
    scores: latestScores,
    scoreHistory: scores.map((s) => ({ area: s.area, score: s.score, date: s.date })),
    blocks: blocks.map((b) => ({
      date: b.date,
      blockKey: b.blockKey,
      completed: b.completed,
      coinsAwarded: b.coinsAwarded,
    })),
    entries: entries.map((e) => ({
      id: e.id,
      date: e.date,
      kind: e.kind,
      note: e.note,
      amountCents: e.amountCents,
      bankVerified: e.bankVerified,
    })),
    scoreboard: { hits, misses, verifiedProfitCents, pendingProfitCents },
    leads: leads.map((l) => ({
      id: l.id,
      name: l.name,
      type: l.type,
      status: l.status,
      valueCents: l.valueCents,
      notes: l.notes,
    })),
    rules: rules.map((r) => ({ id: r.id, text: r.text })),
    desks: MUSE_DESKS.map((d) => ({
      key: d.key,
      label: d.label,
      focus: deskByKey.get(d.key)?.focus ?? "",
      notes: deskByKey.get(d.key)?.notes ?? "",
    })),
  };
}

export type DashboardState = Awaited<ReturnType<typeof getDashboardState>>;
