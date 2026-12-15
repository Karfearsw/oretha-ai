/* ── Billing + entitlement service (server only) ─────────────────────
 * Plan truth: an active/trialing BillingSubscription wins. While
 * BILLING_ENABLED is off, the legacy self-serve User.plan is honored
 * so existing early-access Pro users are not silently downgraded by
 * landing this scaffold. Once billing is enabled, paid access comes
 * only from a subscription record written by a verified webhook or a
 * confirmed crypto invoice — never from a client claim. */

import { prisma } from "@/lib/prisma";
import {
  PLANS,
  PlanLimitError,
  assertAgentCount,
  assertWorkflowCount,
  normalizePlan,
  type PlanId,
} from "@/lib/plans";
import { freePoolConfigs, type ProviderUsageSnapshot } from "@/lib/freePool";
import type { ProviderConfig } from "@/lib/llmTypes";

export function billingEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.BILLING_ENABLED === "1" || env.BILLING_ENABLED === "true";
}

export function cryptoPaymentsEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return (
    env.CRYPTO_PAYMENTS_ENABLED === "1" ||
    env.CRYPTO_PAYMENTS_ENABLED === "true"
  );
}

export function todayKey(now = new Date()): string {
  return now.toISOString().slice(0, 10); // UTC date
}

export interface Entitlement {
  plan: PlanId;
  status: string;
  provider: string;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  source: "subscription" | "legacy" | "default-free";
}

const ACTIVE_STATUSES = new Set(["active", "trialing", "past_due"]);

export async function getEntitlement(userId: string): Promise<Entitlement> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      plan: true,
      billingSubscription: {
        select: {
          plan: true,
          status: true,
          provider: true,
          currentPeriodEnd: true,
          cancelAtPeriodEnd: true,
        },
      },
    },
  });
  const sub = user?.billingSubscription;
  const periodOk =
    !sub?.currentPeriodEnd || sub.currentPeriodEnd.getTime() > Date.now();
  if (sub && ACTIVE_STATUSES.has(sub.status) && periodOk) {
    return {
      plan: normalizePlan(sub.plan),
      status: sub.status,
      provider: sub.provider,
      currentPeriodEnd: sub.currentPeriodEnd,
      cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
      source: "subscription",
    };
  }
  if (!billingEnabled() && user) {
    const legacy = normalizePlan(user.plan);
    if (legacy !== "free") {
      return {
        plan: legacy,
        status: "legacy-early-access",
        provider: "none",
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
        source: "legacy",
      };
    }
  }
  return {
    plan: "free",
    status: sub?.status ?? "none",
    provider: sub?.provider ?? "none",
    currentPeriodEnd: sub?.currentPeriodEnd ?? null,
    cancelAtPeriodEnd: sub?.cancelAtPeriodEnd ?? false,
    source: "default-free",
  };
}

export async function assertCanCreateWorkflow(userId: string): Promise<Entitlement> {
  const entitlement = await getEntitlement(userId);
  const count = await prisma.workflow.count({ where: { userId } });
  assertWorkflowCount(entitlement.plan, count);
  return entitlement;
}

/** Agent creation has no dedicated endpoint yet (crew is catalog/setup
 * driven); this is the server gate that endpoint must call. */
export async function assertCanCreateAgent(
  userId: string,
  currentAgentCount: number,
): Promise<Entitlement> {
  const entitlement = await getEntitlement(userId);
  assertAgentCount(entitlement.plan, currentAgentCount);
  return entitlement;
}

export interface ChatReservation {
  counted: boolean;
  date: string;
  plan: PlanId;
  used: number;
  limit: number;
}

/**
 * Reserve one user-facing chat send against today's plan cap.
 * BYOK chat is not metered (the user pays their own provider).
 * If the metering tables are not migrated yet, fail open with
 * counted=false rather than taking chat down — the deploy checklist
 * still requires migrate deploy before billing is called live.
 */
export async function reserveChatUsage(
  userId: string,
  opts?: { hasByok?: boolean },
): Promise<ChatReservation> {
  const entitlement = await getEntitlement(userId);
  const limit = PLANS[entitlement.plan].dailyMessages;
  const date = todayKey();
  if (opts?.hasByok) {
    return { counted: false, date, plan: entitlement.plan, used: 0, limit };
  }
  try {
    const row = await prisma.usageDay.upsert({
      where: { userId_date: { userId, date } },
      create: { userId, date, plan: entitlement.plan },
      update: { plan: entitlement.plan },
      select: { id: true, messagesReserved: true },
    });
    const claimed = await prisma.usageDay.updateMany({
      where: { id: row.id, messagesReserved: { lt: limit } },
      data: { messagesReserved: { increment: 1 } },
    });
    if (claimed.count === 0) {
      throw new PlanLimitError(
        "message_limit",
        entitlement.plan,
        limit,
        entitlement.plan === "free"
          ? `You've used today's ${limit} free messages. The pool resets tomorrow (UTC) — add your own key in Settings to keep going, or upgrade when billing launches.`
          : `You've reached today's ${limit}-message ${PLANS[entitlement.plan].name} limit. It resets tomorrow (UTC).`,
      );
    }
    return {
      counted: true,
      date,
      plan: entitlement.plan,
      used: row.messagesReserved + 1,
      limit,
    };
  } catch (err) {
    if (err instanceof PlanLimitError) throw err;
    console.error("[billing] usage reserve failed open:", err);
    return { counted: false, date, plan: entitlement.plan, used: 0, limit };
  }
}

export async function completeChatUsage(
  userId: string,
  reservation: ChatReservation | null,
): Promise<void> {
  if (!reservation?.counted) return;
  await prisma.usageDay
    .updateMany({
      where: { userId, date: reservation.date },
      data: { messagesCompleted: { increment: 1 } },
    })
    .catch(() => null);
}

export async function releaseChatUsage(
  userId: string,
  reservation: ChatReservation | null,
): Promise<void> {
  if (!reservation?.counted) return;
  await prisma.usageDay
    .updateMany({
      where: {
        userId,
        date: reservation.date,
        messagesReserved: { gt: 0 },
      },
      data: { messagesReserved: { decrement: 1 } },
    })
    .catch(() => null);
}

/* ── Free-pool provider counters ───────────────────────────────────── */

export async function providerUsageToday(): Promise<ProviderUsageSnapshot[]> {
  try {
    const rows = await prisma.providerUsageDay.findMany({
      where: { date: todayKey() },
      select: { provider: true, model: true, requests: true, exhausted: true },
    });
    return rows;
  } catch {
    return [];
  }
}

/**
 * Atomically claim one free-pool request. Returns false when the
 * provider is exhausted/at cap so routing rotates to the next.
 * Counter DB failure fails open (chat availability first) and is
 * logged; quota honesty then rests on provider 429 rotation.
 */
export async function claimProviderAttempt(cfg: ProviderConfig): Promise<boolean> {
  if (cfg.tier !== "free") return true;
  const date = todayKey();
  const cap = cfg.dailyRequestCap ?? Number.POSITIVE_INFINITY;
  try {
    const row = await prisma.providerUsageDay.upsert({
      where: {
        provider_model_date: { provider: cfg.provider, model: cfg.model, date },
      },
      create: { provider: cfg.provider, model: cfg.model, date },
      update: {},
      select: { id: true },
    });
    const claimed = await prisma.providerUsageDay.updateMany({
      where: { id: row.id, exhausted: false, requests: { lt: cap } },
      data: { requests: { increment: 1 } },
    });
    return claimed.count > 0;
  } catch (err) {
    console.error("[billing] provider claim failed open:", err);
    return true;
  }
}

export async function recordProviderOutcome(
  cfg: ProviderConfig,
  outcome: "success" | "failure",
  errorCode?: string,
): Promise<void> {
  if (cfg.tier !== "free") return;
  const date = todayKey();
  const exhaust =
    outcome === "failure" &&
    (errorCode === "rate_limited" || errorCode === "billing");
  await prisma.providerUsageDay
    .updateMany({
      where: { provider: cfg.provider, model: cfg.model, date },
      data: {
        ...(outcome === "success"
          ? { successes: { increment: 1 } }
          : { failures: { increment: 1 } }),
        ...(exhaust ? { exhausted: true } : {}),
        ...(errorCode ? { lastErrorCode: errorCode } : {}),
      },
    })
    .catch(() => null);
}

export async function billingSummary(userId: string) {
  const entitlement = await getEntitlement(userId);
  const date = todayKey();
  const [usage, providerUsage, workflowCount] = await Promise.all([
    prisma.usageDay
      .findUnique({
        where: { userId_date: { userId, date } },
        select: { messagesReserved: true, messagesCompleted: true },
      })
      .catch(() => null),
    providerUsageToday(),
    prisma.workflow.count({ where: { userId } }).catch(() => 0),
  ]);
  const pool = freePoolConfigs();
  const usageByKey = new Map(
    providerUsage.map((u) => [`${u.provider}::${u.model}`, u]),
  );
  return {
    plan: entitlement.plan,
    status: entitlement.status,
    provider: entitlement.provider,
    currentPeriodEnd: entitlement.currentPeriodEnd,
    cancelAtPeriodEnd: entitlement.cancelAtPeriodEnd,
    limits: {
      maxAgents: PLANS[entitlement.plan].maxAgents,
      maxWorkflows: PLANS[entitlement.plan].maxWorkflows,
      dailyMessages: PLANS[entitlement.plan].dailyMessages,
    },
    usage: {
      date,
      messagesUsed: usage?.messagesReserved ?? 0,
      messagesCompleted: usage?.messagesCompleted ?? 0,
      workflows: workflowCount,
    },
    freePool: pool.map((cfg) => {
      const u = usageByKey.get(`${cfg.provider}::${cfg.model}`);
      return {
        provider: cfg.provider,
        model: cfg.model,
        dailyCap: cfg.dailyRequestCap ?? null,
        usedToday: u?.requests ?? 0,
        exhausted: u?.exhausted ?? false,
      };
    }),
    billingEnabled: billingEnabled(),
    cryptoPaymentsEnabled: cryptoPaymentsEnabled(),
  };
}

export async function activateEntitlement(args: {
  userId: string;
  plan: PlanId;
  provider: "stripe" | "crypto";
  status?: string;
  currentPeriodStart?: Date | null;
  currentPeriodEnd?: Date | null;
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  stripePriceId?: string | null;
  cryptoProcessor?: string | null;
  cancelAtPeriodEnd?: boolean;
}): Promise<void> {
  await prisma.$transaction([
    prisma.billingSubscription.upsert({
      where: { userId: args.userId },
      create: {
        userId: args.userId,
        plan: args.plan,
        status: args.status ?? "active",
        provider: args.provider,
        currentPeriodStart: args.currentPeriodStart ?? null,
        currentPeriodEnd: args.currentPeriodEnd ?? null,
        stripeCustomerId: args.stripeCustomerId ?? null,
        stripeSubscriptionId: args.stripeSubscriptionId ?? null,
        stripePriceId: args.stripePriceId ?? null,
        cryptoProcessor: args.cryptoProcessor ?? null,
        cancelAtPeriodEnd: args.cancelAtPeriodEnd ?? false,
      },
      update: {
        plan: args.plan,
        status: args.status ?? "active",
        provider: args.provider,
        currentPeriodStart: args.currentPeriodStart ?? undefined,
        currentPeriodEnd: args.currentPeriodEnd ?? undefined,
        stripeCustomerId: args.stripeCustomerId ?? undefined,
        stripeSubscriptionId: args.stripeSubscriptionId ?? undefined,
        stripePriceId: args.stripePriceId ?? undefined,
        cryptoProcessor: args.cryptoProcessor ?? undefined,
        cancelAtPeriodEnd: args.cancelAtPeriodEnd ?? undefined,
      },
    }),
    prisma.user.update({
      where: { id: args.userId },
      data: { plan: args.plan },
    }),
  ]);
}

export async function downgradeEntitlement(
  userId: string,
  status = "canceled",
): Promise<void> {
  await prisma.$transaction([
    prisma.billingSubscription.updateMany({
      where: { userId },
      data: { plan: "free", status, cancelAtPeriodEnd: false },
    }),
    prisma.user.update({ where: { id: userId }, data: { plan: "free" } }),
  ]);
}
