/* ── Oretha plan definitions ─────────────────────────────────────────
 * One source of truth for what each plan includes. Prices are NOT
 * invented here: paid plans reference Stripe Price IDs from env, and
 * the display label stays "Price TBD" until the owner sets one.
 * Enforcement lives server-side in src/lib/billing.ts; this module is
 * pure so pricing/profile UI can import it too. */

export type PlanId = "free" | "pro" | "team";

export interface PlanDefinition {
  id: PlanId;
  name: string;
  tagline: string;
  /** null = unlimited */
  maxAgents: number | null;
  maxWorkflows: number;
  /** User-facing chat sends per UTC day. BYOK chat is not metered. */
  dailyMessages: number;
  modelAccess: "pooled-free" | "paid-priority" | "paid-priority-team";
  features: string[];
  /** Env var holding the Stripe Price ID (paid plans only). */
  stripePriceEnv?: string;
  /** Env var holding an owner-set display label, e.g. "$12/month". */
  priceLabelEnv?: string;
  purchasable: boolean;
}

export const PLANS: Record<PlanId, PlanDefinition> = {
  free: {
    id: "free",
    name: "Free",
    tagline: "Basic chat on pooled community models",
    maxAgents: 3,
    maxWorkflows: 1,
    dailyMessages: 20,
    modelAccess: "pooled-free",
    features: [
      "3 agents in your crew",
      "1 scheduled workflow",
      "20 messages a day on pooled free models",
      "Bring your own key anytime — it rides first",
      "Oretha Pilot try-it: 5 minutes a day (rolling out, Windows)",
      "Koloqua Whisper dictation: 10 minutes a day",
    ],
    purchasable: false,
  },
  pro: {
    id: "pro",
    name: "Pro",
    tagline: "Priority models and room to run",
    maxAgents: null,
    maxWorkflows: 5,
    dailyMessages: 1000,
    modelAccess: "paid-priority",
    features: [
      "Unlimited agents in your crew",
      "Up to 5 scheduled workflows",
      "1,000 messages a day",
      "Priority paid models, free pool as backup",
      "Oretha Pilot: 120 minutes a day (rolling out, Windows)",
      "Koloqua Whisper dictation: 120 minutes a day",
    ],
    stripePriceEnv: "STRIPE_PRO_PRICE_ID",
    priceLabelEnv: "PRO_PRICE_LABEL",
    purchasable: true,
  },
  team: {
    id: "team",
    name: "Team",
    tagline: "Shared crew for a small team (coming later)",
    maxAgents: null,
    maxWorkflows: 25,
    dailyMessages: 5000,
    modelAccess: "paid-priority-team",
    features: [
      "Everything in Pro",
      "Up to 25 scheduled workflows",
      "5,000 messages a day",
      "Team seats — design stub, not sold yet",
    ],
    stripePriceEnv: "STRIPE_TEAM_PRICE_ID",
    priceLabelEnv: "TEAM_PRICE_LABEL",
    purchasable: false,
  },
};

export const PLAN_IDS = Object.keys(PLANS) as PlanId[];

export function normalizePlan(value: string | null | undefined): PlanId {
  const v = (value ?? "free").trim().toLowerCase();
  return v === "pro" || v === "team" ? v : "free";
}

export function planDefinition(value: string | null | undefined): PlanDefinition {
  return PLANS[normalizePlan(value)];
}

/** Owner-set price label, or an honest TBD. Never invent a price. */
export function priceLabel(
  plan: PlanId,
  env: Record<string, string | undefined> = process.env,
): string {
  if (plan === "free") return "$0";
  const def = PLANS[plan];
  const label = def.priceLabelEnv ? env[def.priceLabelEnv]?.trim() : "";
  return label || "Price TBD";
}

export function stripePriceId(
  plan: PlanId,
  env: Record<string, string | undefined> = process.env,
): string | null {
  const def = PLANS[plan];
  if (!def.stripePriceEnv) return null;
  return env[def.stripePriceEnv]?.trim() || null;
}

export class PlanLimitError extends Error {
  code: "agent_limit" | "workflow_limit" | "message_limit";
  plan: PlanId;
  limit: number;
  constructor(
    code: PlanLimitError["code"],
    plan: PlanId,
    limit: number,
    message: string,
  ) {
    super(message);
    this.name = "PlanLimitError";
    this.code = code;
    this.plan = plan;
    this.limit = limit;
  }
}

export function assertAgentCount(plan: PlanId, currentCount: number): void {
  const max = PLANS[plan].maxAgents;
  if (max !== null && currentCount >= max) {
    throw new PlanLimitError(
      "agent_limit",
      plan,
      max,
      `Your ${PLANS[plan].name} plan includes ${max} agents. Upgrade to add more.`,
    );
  }
}

export function assertWorkflowCount(plan: PlanId, currentCount: number): void {
  const max = PLANS[plan].maxWorkflows;
  if (currentCount >= max) {
    throw new PlanLimitError(
      "workflow_limit",
      plan,
      max,
      `Your ${PLANS[plan].name} plan includes ${max} workflow${max === 1 ? "" : "s"}. Delete one or upgrade to add more.`,
    );
  }
}
