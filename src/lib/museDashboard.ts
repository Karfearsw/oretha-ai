/* Muse Dashboard shared rules.
 *
 * One home for the dashboard's vocabulary and scoring so the API, the
 * UI, and any future agent tooling all agree. Everything here is pure
 * and unit-testable: no I/O, no Date.now() except where a caller passes
 * a date in.
 *
 * Money honesty rule: coins are a game score earned from routine
 * blocks. Profit is bank-verified dollars. The two are never added
 * together, converted, or displayed as the same thing.
 */

export const MUSE_AREAS = [
  { key: "wealth", label: "Wealth" },
  { key: "health", label: "Health" },
  { key: "relationships", label: "Relationships" },
  { key: "intellect", label: "Intellect" },
  { key: "spiritual", label: "Spiritual" },
  { key: "emotions", label: "Emotions" },
] as const;
export type MuseAreaKey = (typeof MUSE_AREAS)[number]["key"];
export const MUSE_AREA_KEYS = MUSE_AREAS.map((a) => a.key) as MuseAreaKey[];

export const GARDEN_PHASES = ["WATER", "ROOTS", "BLOOM", "HARVEST"] as const;
export type GardenPhase = (typeof GARDEN_PHASES)[number];

export const MUSE_PILLARS = ["Money", "Gym", "Content", "Dating-Local"] as const;
export type MusePillar = (typeof MUSE_PILLARS)[number];

/* The 16-block scored daily routine. Each completed block awards its
 * coins once per local calendar day; unchecking removes them. */
export const MUSE_BLOCKS = [
  { key: "wake-water", label: "Wake up + water", pillar: "Gym", coins: 10 },
  { key: "prayer", label: "Prayer / reflection", pillar: "Content", coins: 10 },
  { key: "move-body", label: "Move your body", pillar: "Gym", coins: 15 },
  { key: "money-check", label: "Money check", pillar: "Money", coins: 10 },
  { key: "deep-work", label: "Deep work block", pillar: "Money", coins: 20 },
  { key: "content-rep", label: "Content rep", pillar: "Content", coins: 15 },
  { key: "outreach", label: "Sales / outreach rep", pillar: "Money", coins: 15 },
  { key: "learn", label: "Learn something", pillar: "Content", coins: 10 },
  { key: "build", label: "Build / ship one thing", pillar: "Money", coins: 15 },
  { key: "relationship", label: "Relationship touch", pillar: "Dating-Local", coins: 10 },
  { key: "local-social", label: "Local / social rep", pillar: "Dating-Local", coins: 10 },
  { key: "home-reset", label: "Home reset", pillar: "Gym", coins: 5 },
  { key: "food", label: "Eat on plan", pillar: "Gym", coins: 10 },
  { key: "review-numbers", label: "Review the numbers", pillar: "Money", coins: 10 },
  { key: "plan-tomorrow", label: "Plan tomorrow", pillar: "Content", coins: 10 },
  { key: "lights-out", label: "Lights out on time", pillar: "Gym", coins: 10 },
] as const satisfies readonly {
  key: string;
  label: string;
  pillar: MusePillar;
  coins: number;
}[];
export type MuseBlockKey = (typeof MUSE_BLOCKS)[number]["key"];
export const MUSE_BLOCK_KEYS = MUSE_BLOCKS.map((b) => b.key) as MuseBlockKey[];
export const MAX_DAILY_COINS = MUSE_BLOCKS.reduce((sum, b) => sum + b.coins, 0);

export function blockCoins(key: string): number {
  return MUSE_BLOCKS.find((b) => b.key === key)?.coins ?? 0;
}

/* Level ladder, by lifetime coins earned from completed blocks. */
export const MUSE_LEVELS = [
  { name: "Seed", minCoins: 0 },
  { name: "Sprout", minCoins: 250 },
  { name: "Sapling", minCoins: 1000 },
  { name: "Young Tree", minCoins: 2500 },
  { name: "Canopy", minCoins: 5000 },
  { name: "Grove", minCoins: 10000 },
] as const;

export function levelForCoins(coins: number) {
  const safe = Math.max(0, Math.floor(coins));
  let current: (typeof MUSE_LEVELS)[number] = MUSE_LEVELS[0];
  let next: (typeof MUSE_LEVELS)[number] | null = null;
  for (let i = 0; i < MUSE_LEVELS.length; i++) {
    if (safe >= MUSE_LEVELS[i].minCoins) {
      current = MUSE_LEVELS[i];
      next = MUSE_LEVELS[i + 1] ?? null;
    }
  }
  const progress = next
    ? (safe - current.minCoins) / (next.minCoins - current.minCoins)
    : 1;
  return {
    name: current.name,
    minCoins: current.minCoins,
    nextName: next?.name ?? null,
    nextAt: next?.minCoins ?? null,
    coinsToNext: next ? next.minCoins - safe : 0,
    progress: Math.min(1, Math.max(0, progress)),
  };
}

export const MUSE_DESKS = [
  { key: "content-studio", label: "Content Studio" },
  { key: "money-desk", label: "Money Desk" },
  { key: "deals-desk", label: "Deals Desk" },
  { key: "build-lab", label: "Build Lab" },
  { key: "life-growth", label: "Life & Growth" },
  { key: "research-shelf", label: "Research Shelf" },
] as const;
export type MuseDeskKey = (typeof MUSE_DESKS)[number]["key"];
export const MUSE_DESK_KEYS = MUSE_DESKS.map((d) => d.key) as MuseDeskKey[];

export const LEAD_STATUSES = ["new", "working", "waiting", "won", "lost"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const ENTRY_KINDS = ["hit", "miss", "profit"] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

/* The 7 setup questions. Answers personalize the dashboard (focus
 * lines on desks, garden phase, first standing rule) and save to the
 * account. Every question is skippable. */
export const SETUP_QUESTIONS = [
  { key: "mainFocus", label: "What is your main focus this season?", hint: "One line. The thing everything else serves." },
  { key: "gardenPhase", label: "Where is your garden right now?", hint: "Water, Roots, Bloom, or Harvest — pick the honest one." },
  { key: "moneyGoal", label: "What is your money goal?", hint: "A number or a milestone. Yours, not a guru's." },
  { key: "healthFocus", label: "What is your health focus?", hint: "Training, sleep, food — the one that matters most now." },
  { key: "relationshipFocus", label: "What is your relationship focus?", hint: "Family, dating, community — where the reps go." },
  { key: "learningFocus", label: "What are you learning?", hint: "The skill this season is building." },
  { key: "nonNegotiable", label: "What is one rule you will not break?", hint: "It becomes your first standing rule. You can edit it anytime." },
] as const;
export type SetupAnswerKey = (typeof SETUP_QUESTIONS)[number]["key"];
export type SetupAnswers = Partial<Record<SetupAnswerKey, string>>;

/* ── Validation helpers (shared by API routes) ─────────────────────── */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateKey(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Local calendar date key (YYYY-MM-DD) for a Date in the caller's zone. */
export function localDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function clampScore(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  return value.trim().slice(0, max);
}

/** Dollars-and-cents input → integer cents, or null when invalid. */
export function dollarsToCents(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < 0 || value > 100_000_000) return null;
  return Math.round(value * 100);
}

export function formatDollars(cents: number): string {
  return (cents / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  });
}
