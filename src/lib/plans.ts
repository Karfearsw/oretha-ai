/* ── Oretha plan definitions ─────────────────────────────────────────
 * One source of truth for pricing + what each plan includes. Owner
 * pricing set Dec 16, 2026: Pro $12/mo Africa-first. Env overrides
 * (PRO_PRICE_LABEL etc.) still win for display; Stripe Price IDs come
 * from env. Enforcement lives server-side (billing.ts, pilot.ts);
 * this module is pure so pricing/profile UI can import it too. */

export type PlanId = "free" | "pro" | "team";

export interface PlanDefinition {
  id: PlanId;
  name: string;
  tagline: string;
  /** USD per month, monthly billing. Team is per seat. */
  monthlyUsd: number;
  /** USD per year, annual billing (2 months free). Team per seat. */
  annualUsd: number;
  perSeat: boolean;
  /** Pro with bring-your-own-key. Null = no BYOK discount. */
  byokMonthlyUsd: number | null;
  /** null = unlimited */
  maxAgents: number | null;
  maxWorkflows: number;
  /** User-facing chat sends per UTC day. BYOK chat is not metered. */
  dailyMessages: number;
  /** Oretha Pilot minutes per day (rolling out, Windows). */
  pilotDailyMinutes: number;
  /** Koloqua dictation minutes per day. */
  koloquaDailyMinutes: number;
  /** Specialist agents included in the plan. */
  includedSpecialists: number;
  modelAccess: "pooled-free" | "paid-priority" | "paid-priority-team";
  features: string[];
  /** Env var holding the Stripe Price ID, monthly (paid plans only). */
  stripePriceEnv?: string;
  /** Env var holding the Stripe Price ID, annual. */
  stripeAnnualPriceEnv?: string;
  /** Env var holding an owner-set display label override. */
  priceLabelEnv?: string;
  purchasable: boolean;
}

export const PLANS: Record<PlanId, PlanDefinition> = {
  free: {
    id: "free",
    name: "Free",
    tagline: "Start your crew — real models, shared capacity",
    monthlyUsd: 0,
    annualUsd: 0,
    perSeat: false,
    byokMonthlyUsd: null,
    maxAgents: 3,
    maxWorkflows: 1,
    dailyMessages: 20,
    pilotDailyMinutes: 5,
    koloquaDailyMinutes: 10,
    includedSpecialists: 0,
    modelAccess: "pooled-free",
    features: [
      "3 agents in your crew",
      "1 scheduled workflow",
      "20 messages a day on pooled free models",
      "Prompt Forge — build sharper prompts",
      "Koloqua Whisper dictation: 10 minutes a day",
      "Oretha Pilot try-it: 5 minutes a day (rolling out, Windows)",
      "Core connectors",
      "Muse Dashboard starter",
      "Bring your own key anytime — it rides first",
    ],
    purchasable: false,
  },
  pro: {
    id: "pro",
    name: "Pro",
    tagline: "The full crew, priority models, room to run",
    monthlyUsd: 12,
    annualUsd: 120,
    perSeat: false,
    byokMonthlyUsd: 8,
    maxAgents: null,
    maxWorkflows: 5,
    dailyMessages: 1000,
    pilotDailyMinutes: 120,
    koloquaDailyMinutes: 120,
    includedSpecialists: 2,
    modelAccess: "paid-priority",
    features: [
      "Unlimited agents in your crew",
      "Up to 5 scheduled workflows",
      "1,000 messages a day, priority models",
      "Oretha Pilot: 120 minutes a day (rolling out, Windows)",
      "Koloqua Whisper dictation: 120 minutes a day",
      "All 38 connectors + MCP server hub",
      "2 specialist agents included (rolling out)",
      "Full Muse Dashboard",
      "Passkey sign-in",
      "Bring your own key: Pro drops to $8/month",
    ],
    stripePriceEnv: "STRIPE_PRO_PRICE_ID",
    stripeAnnualPriceEnv: "STRIPE_PRO_ANNUAL_PRICE_ID",
    priceLabelEnv: "PRO_PRICE_LABEL",
    purchasable: true,
  },
  team: {
    id: "team",
    name: "Team",
    tagline: "One crew, shared across your whole team",
    monthlyUsd: 25,
    annualUsd: 250,
    perSeat: true,
    byokMonthlyUsd: null,
    maxAgents: null,
    maxWorkflows: 25,
    dailyMessages: 5000,
    pilotDailyMinutes: 300,
    koloquaDailyMinutes: 300,
    includedSpecialists: 4,
    modelAccess: "paid-priority-team",
    features: [
      "Everything in Pro, per seat",
      "Shared agents and connectors",
      "Admin controls and seat management",
      "Pooled Pilot 300 + Koloqua 300 minutes a day",
      "All 4 specialist agents included (rolling out)",
      "Melegueta red-team access",
      "Priority support",
    ],
    stripePriceEnv: "STRIPE_TEAM_PRICE_ID",
    stripeAnnualPriceEnv: "STRIPE_TEAM_ANNUAL_PRICE_ID",
    priceLabelEnv: "TEAM_PRICE_LABEL",
    purchasable: true,
  },
};

export const PLAN_IDS = Object.keys(PLANS) as PlanId[];

/** Founder's rate: first N Pro subscribers lock $12/mo for life. */
export const FOUNDER_RATE = { seats: 100, monthlyUsd: 12 } as const;

/* ── Credits ─────────────────────────────────────────────────────────
 * Top-ups that never expire and stack on any plan. Burn rates are
 * launch rates, subject to tuning — stated plainly in docs/billing.md,
 * never changed silently for credits already bought. */

export interface CreditPack {
  id: "starter" | "builder" | "power";
  name: string;
  usd: number;
  credits: number;
  tagline: string;
  stripePriceEnv: string;
}

export const CREDIT_PACKS: CreditPack[] = [
  { id: "starter", name: "Starter", usd: 5, credits: 100, tagline: "A heavy week, covered", stripePriceEnv: "STRIPE_CREDITS_STARTER_PRICE_ID" },
  { id: "builder", name: "Builder", usd: 15, credits: 350, tagline: "For daily Pilot and dictation", stripePriceEnv: "STRIPE_CREDITS_BUILDER_PRICE_ID" },
  { id: "power", name: "Power", usd: 40, credits: 1000, tagline: "Run the whole crew hard", stripePriceEnv: "STRIPE_CREDITS_POWER_PRICE_ID" },
];

export const CREDIT_BURN = [
  { action: "Oretha Pilot computer control", rate: "1 credit / minute" },
  { action: "Koloqua dictation", rate: "1 credit / 2 minutes" },
  { action: "Premium model run", rate: "2 credits / run" },
  { action: "Specialist agent run", rate: "1 credit / run" },
] as const;

/* ── Specialist agents ───────────────────────────────────────────────
 * Pre-built workers with job titles. $9/agent/mo à la carte;
 * 2 included in Pro, all 4 in Team. Rolling out until each is live. */

export interface SpecialistAgent {
  id: string;
  name: string;
  job: string;
  monthlyUsd: number;
  status: "rolling-out";
  stripePriceEnv: string;
}

export const SPECIALIST_AGENTS: SpecialistAgent[] = [
  { id: "sales-coach", name: "Sales Coach", job: "Call prep, objection drills, follow-up drafts", monthlyUsd: 9, status: "rolling-out", stripePriceEnv: "STRIPE_AGENT_SALES_COACH_PRICE_ID" },
  { id: "wholesaling-analyst", name: "Wholesaling Analyst", job: "Deal math, MAO checks, buyer matching", monthlyUsd: 9, status: "rolling-out", stripePriceEnv: "STRIPE_AGENT_WHOLESALING_PRICE_ID" },
  { id: "content-engine", name: "Content Engine", job: "Posts, captions, and a content calendar", monthlyUsd: 9, status: "rolling-out", stripePriceEnv: "STRIPE_AGENT_CONTENT_PRICE_ID" },
  { id: "office-manager", name: "Office Manager", job: "Inbox triage, scheduling, paperwork", monthlyUsd: 9, status: "rolling-out", stripePriceEnv: "STRIPE_AGENT_OFFICE_PRICE_ID" },
];

/* ── Comparison table ────────────────────────────────────────────────
 * true = included, false = not included, string = the value shown. */

export interface ComparisonRow {
  label: string;
  free: boolean | string;
  pro: boolean | string;
  team: boolean | string;
}

export const COMPARISON: ComparisonRow[] = [
  { label: "Agents in your crew", free: "3", pro: "Unlimited", team: "Unlimited, shared" },
  { label: "Scheduled workflows", free: "1", pro: "5", team: "25" },
  { label: "Messages a day", free: "20", pro: "1,000", team: "5,000" },
  { label: "Models", free: "Pooled free", pro: "Priority + free backup", team: "Priority + free backup" },
  { label: "Prompt Forge", free: true, pro: true, team: true },
  { label: "Koloqua dictation", free: "10 min/day", pro: "120 min/day", team: "300 min/day pooled" },
  { label: "Oretha Pilot (rolling out)", free: "5 min/day", pro: "120 min/day", team: "300 min/day pooled" },
  { label: "Connectors", free: "Core", pro: "All 38 + MCP hub", team: "All 38 + MCP hub, shared" },
  { label: "Specialist agents (rolling out)", free: "$9 each", pro: "2 included", team: "All 4 included" },
  { label: "Muse Dashboard", free: "Starter", pro: "Full", team: "Full" },
  { label: "Passkey sign-in", free: true, pro: true, team: true },
  { label: "Bring your own key", free: "Rides first", pro: "Rides first, $8/mo", team: "Rides first" },
  { label: "Credits top-ups (never expire)", free: true, pro: true, team: true },
  { label: "Admin controls", free: false, pro: false, team: true },
  { label: "Melegueta red-team", free: false, pro: false, team: true },
  { label: "Support", free: "Community", pro: "Standard", team: "Priority" },
];

export function normalizePlan(value: string | null | undefined): PlanId {
  const v = (value ?? "free").trim().toLowerCase();
  return v === "pro" || v === "team" ? v : "free";
}

export function planDefinition(value: string | null | undefined): PlanDefinition {
  return PLANS[normalizePlan(value)];
}

/** Display price. Env label override wins; else owner-set price. */
export function priceLabel(
  plan: PlanId,
  env: Record<string, string | undefined> = process.env,
): string {
  if (plan === "free") return "$0";
  const def = PLANS[plan];
  const label = def.priceLabelEnv ? env[def.priceLabelEnv]?.trim() : "";
  return label || `$${def.monthlyUsd}`;
}

export function stripePriceId(
  plan: PlanId,
  env: Record<string, string | undefined> = process.env,
  interval: "monthly" | "annual" = "monthly",
): string | null {
  const def = PLANS[plan];
  const envVar = interval === "annual" ? def.stripeAnnualPriceEnv : def.stripePriceEnv;
  if (!envVar) return null;
  return env[envVar]?.trim() || null;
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
