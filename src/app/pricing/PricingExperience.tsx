"use client";

/* Wow pricing experience — ChatGPT-style structure, Oretha skin.
 * Every number comes from src/lib/plans.ts (single source of truth).
 * CTAs stay honest: checkout flag off → Rolling out / waitlist copy,
 * never a fake Buy. No fake counters, stats, or testimonials. */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Bot,
  Check,
  ChevronDown,
  Coins,
  Crown,
  KeyRound,
  Mic,
  Minus,
  MonitorSmartphone,
  PenLine,
  PhoneCall,
  Plug,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  COMPARISON,
  CREDIT_BURN,
  CREDIT_PACKS,
  FOUNDER_RATE,
  PLANS,
  SPECIALIST_AGENTS,
  type PlanId,
} from "@/lib/plans";
import { PricingActions } from "./PricingActions";

const ORDER: PlanId[] = ["free", "pro", "team"];

const AGENT_ICONS: Record<string, typeof PhoneCall> = {
  "sales-coach": PhoneCall,
  "wholesaling-analyst": TrendingUp,
  "content-engine": PenLine,
  "office-manager": Users,
};

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const fn = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, []);
  return reduced;
}

/** Animated price that counts/flips between monthly and annual. */
function AnimatedPrice({ value, reduced }: { value: number; reduced: boolean }) {
  const [shown, setShown] = useState(value);
  const prev = useRef(value);
  useEffect(() => {
    if (reduced || prev.current === value) {
      setShown(value);
      prev.current = value;
      return;
    }
    const from = prev.current;
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 450);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(from + (value - from) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
      else prev.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduced]);
  return <span>${shown}</span>;
}

/** Minute/credit bar that fills when scrolled into view. */
function MeterBar({
  pct,
  label,
  value,
  reduced,
}: {
  pct: number;
  label: string;
  value: string;
  reduced: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(reduced);
  useEffect(() => {
    if (reduced) {
      setOn(true);
      return;
    }
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setOn(true)),
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reduced]);
  return (
    <div ref={ref}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[13px] font-medium text-sand">{label}</span>
        <span className="font-display text-[14px] font-bold text-cream">{value}</span>
      </div>
      <div
        className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/8"
        role="img"
        aria-label={`${label}: ${value}`}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-gold to-violet transition-[width] duration-1000 ease-out motion-reduce:transition-none"
          style={{ width: on ? `${Math.max(3, Math.min(100, pct))}%` : "0%" }}
        />
      </div>
    </div>
  );
}

function Cell({ v }: { v: boolean | string }) {
  if (v === true)
    return (
      <span className="inline-flex items-center gap-1 text-cream">
        <Check size={16} className="text-gold" aria-hidden />
        <span className="sr-only">Included</span>
      </span>
    );
  if (v === false)
    return (
      <span className="inline-flex items-center text-clay">
        <Minus size={16} aria-hidden />
        <span className="sr-only">Not included</span>
      </span>
    );
  return <span className="text-sand">{v}</span>;
}

const FAQ: { q: string; a: string }[] = [
  {
    q: "Why is Pro $12 when global tools charge $20?",
    a: "Oretha is built Africa-first. We priced Pro for the people we're building for, not for a San Francisco cost base — same priority models, full connectors, Pilot and Koloqua minutes, at $12 a month or $120 a year.",
  },
  {
    q: "What is the founder's rate?",
    a: `The first ${FOUNDER_RATE.seats} Pro subscribers lock $${FOUNDER_RATE.monthlyUsd}/month for life. If the price ever rises, founders keep theirs. No countdown timers, no fake counters — when the seats are gone, the rate closes.`,
  },
  {
    q: "Do credits expire?",
    a: "No. Credits never expire and stack on any plan, including Free. Buy a pack in a heavy month, spend it whenever. Burn rates are launch rates; if they ever change, credits you already bought keep the rate you bought them at.",
  },
  {
    q: "What does bring-your-own-key do?",
    a: "Add your own provider API key in Settings and it rides first on every plan — your usage, your provider bill, not metered by Oretha. On Pro it also drops your subscription to $8/month, because your runs cost us nothing.",
  },
  {
    q: "Can I pay from Africa?",
    a: "Card checkout is rolling out first. Mobile-money payment is coming soon — it's a priority for us, not an afterthought, and regional pricing notes will land with it. Until checkout opens, Free works today and your own key rides first.",
  },
  {
    q: "What are specialist agents?",
    a: "Pre-built workers with job titles — Sales Coach, Wholesaling Analyst, Content Engine, Office Manager — $9 per agent per month. Pro includes 2, Team includes all 4. They're rolling out one by one; you'll only ever pay for one that's live.",
  },
  {
    q: "Can I cancel anytime?",
    a: "Yes. Cancel in one tap from your profile; you keep Pro until the end of the period you paid for, then drop to Free. Your agents, connectors, and credits stay yours.",
  },
];

export function PricingExperience({
  billingEnabled,
  cryptoEnabled,
}: {
  billingEnabled: boolean;
  cryptoEnabled: boolean;
}) {
  const [annual, setAnnual] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const reduced = useReducedMotion();
  const checkoutOpen = billingEnabled || cryptoEnabled;

  return (
    <>
      {/* ── Hero + toggle ─────────────────────────────────────── */}
      <section className="mx-auto mt-10 max-w-[760px] text-center">
        <p className="inline-flex items-center gap-1.5 rounded-full border border-gold/30 bg-gold/10 px-3.5 py-1.5 text-[12.5px] font-semibold text-cream">
          <Sparkles size={14} className="text-gold" aria-hidden />
          Africa-first pricing — global tools charge $20, Oretha Pro is $12
        </p>
        <h1 className="mt-5 font-display text-[36px] font-bold leading-[1.08] text-cream sm:text-[52px]">
          Your crew. Your tools.
          <br />
          <span className="bg-gradient-to-r from-gold to-violet bg-clip-text text-transparent">
            One honest price.
          </span>
        </h1>
        <p className="mx-auto mt-4 max-w-[620px] text-[15.5px] leading-relaxed text-sand">
          Start free on pooled community models. Go Pro for priority models,
          all 38 connectors, Pilot computer control, and Koloqua dictation —
          priced for Africa first.
        </p>

        <div
          className="mx-auto mt-7 inline-flex rounded-full border border-white/10 bg-elevated p-1"
          role="group"
          aria-label="Billing period"
        >
          {(["Monthly", "Annual"] as const).map((label) => {
            const isAnnual = label === "Annual";
            const active = annual === isAnnual;
            return (
              <button
                key={label}
                type="button"
                aria-pressed={active}
                onClick={() => setAnnual(isAnnual)}
                className={`min-h-11 rounded-full px-5 font-display text-[14px] font-semibold transition motion-reduce:transition-none ${
                  active
                    ? "bg-gradient-to-r from-gold to-violet text-canvas"
                    : "text-sand hover:text-cream"
                }`}
              >
                {label}
                {isAnnual ? (
                  <span className={active ? "text-canvas/80" : "text-gold"}>
                    {" "}· 2 months free
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Founder's rate — honest copy, no fake counter */}
        <div className="mx-auto mt-6 max-w-[560px] rounded-[16px] border border-violet/30 bg-violet/10 px-5 py-4">
          <p className="flex items-center justify-center gap-2 font-display text-[14.5px] font-bold text-cream">
            <Crown size={16} className="text-gold" aria-hidden />
            Founder&apos;s rate: first {FOUNDER_RATE.seats} Pro members lock $
            {FOUNDER_RATE.monthlyUsd}/month for life
          </p>
          <p className="mt-1 text-[13px] leading-snug text-sand">
            When the {FOUNDER_RATE.seats} seats are gone, the rate closes.
            Founders never pay a price rise.
          </p>
        </div>
        {!checkoutOpen ? (
          <p className="mt-4 text-[13px] font-medium text-sand">
            Billing is rolling out — checkout isn&apos;t open yet. Free works
            today; Pro and Team join the waitlist below.
          </p>
        ) : null}
      </section>

      {/* ── Tier cards ────────────────────────────────────────── */}
      <section
        className="mt-10 grid items-stretch gap-4 md:grid-cols-3"
        aria-label="Plans"
      >
        {ORDER.map((id) => {
          const plan = PLANS[id];
          const featured = id === "pro";
          const price = annual
            ? Math.round(plan.annualUsd / 12)
            : plan.monthlyUsd;
          return (
            <article
              key={id}
              className={
                featured
                  ? "relative flex flex-col rounded-[22px] bg-gradient-to-b from-gold via-violet/60 to-violet p-[1.5px] shadow-[0_0_44px_rgba(212,160,23,0.22)] md:-my-3"
                  : "flex flex-col rounded-[22px] border border-white/8 bg-elevated"
              }
            >
              <div
                className={`flex flex-1 flex-col rounded-[21px] p-6 ${
                  featured ? "bg-canvas" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-[20px] font-bold text-cream">
                    {plan.name}
                  </h2>
                  {featured ? (
                    <span className="rounded-full bg-gradient-to-r from-gold to-violet px-3 py-1 text-[11.5px] font-bold uppercase tracking-wide text-canvas">
                      Most popular
                    </span>
                  ) : id === "team" ? (
                    <span className="rounded-full border border-white/12 px-3 py-1 text-[11.5px] font-semibold text-sand">
                      Rolling out
                    </span>
                  ) : null}
                </div>
                <p className="mt-1.5 min-h-[40px] text-[13.5px] leading-snug text-sand">
                  {plan.tagline}
                </p>
                <p className="mt-3 font-display text-[44px] font-bold leading-none text-cream">
                  <AnimatedPrice value={price} reduced={reduced} />
                  <span className="text-[14px] font-medium text-sand">
                    {" "}
                    / month{plan.perSeat ? " / seat" : ""}
                  </span>
                </p>
                <p className="mt-1.5 min-h-[20px] text-[12.5px] text-sand">
                  {id === "free"
                    ? "Free forever"
                    : annual
                      ? `Billed $${plan.annualUsd}/year${plan.perSeat ? " per seat" : ""} — 2 months free`
                      : `or $${plan.annualUsd}/year${plan.perSeat ? " per seat" : ""} — 2 months free`}
                  {plan.byokMonthlyUsd
                    ? ` · $${plan.byokMonthlyUsd}/mo with your own key`
                    : ""}
                </p>
                <ul className="mt-5 flex flex-1 flex-col gap-2.5">
                  {plan.features.map((f) => (
                    <li
                      key={f}
                      className="flex items-start gap-2.5 text-[13.5px] leading-snug text-sand"
                    >
                      <Check
                        size={16}
                        className="mt-0.5 shrink-0 text-gold"
                        aria-hidden
                      />
                      {f}
                    </li>
                  ))}
                </ul>
                <div className="mt-7">
                  {id === "free" ? (
                    <Link
                      href="/signup"
                      className="flex min-h-[50px] w-full items-center justify-center rounded-[14px] bg-gold px-5 font-display text-[15px] font-semibold text-canvas transition active:scale-[0.98] motion-reduce:transition-none"
                    >
                      Start free
                    </Link>
                  ) : id === "pro" ? (
                    <PricingActions
                      billingEnabled={billingEnabled}
                      cryptoEnabled={cryptoEnabled}
                    />
                  ) : (
                    <div className="flex flex-col gap-2">
                      <Link
                        href="/signup"
                        className="flex min-h-[50px] w-full items-center justify-center rounded-[14px] border border-white/14 px-5 font-display text-[15px] font-semibold text-cream transition hover:bg-white/5"
                      >
                        Join the Team waitlist
                      </Link>
                      <p className="text-center text-[12px] leading-snug text-sand">
                        Team seats are rolling out — start on Pro today.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </section>

      {/* ── Model lineup strip ────────────────────────────────── */}
      <section
        className="mt-14 rounded-[20px] border border-white/8 bg-elevated p-6"
        aria-label="Models inside"
      >
        <h2 className="font-display text-[19px] font-bold text-cream">
          What&apos;s inside
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {[
            {
              icon: Sparkles,
              title: "Pooled free models",
              body: "Free chat rotates across community model allowances. Busy day? You get a plain “free tier busy” — never a fake answer.",
              badge: "Free plan",
            },
            {
              icon: Crown,
              title: "Priority models",
              body: "Pro and Team ride paid priority models first, with the free pool as backup so chat keeps moving.",
              badge: "Pro + Team",
            },
            {
              icon: KeyRound,
              title: "Your key, or fully local",
              body: "Bring your own API key on any plan — it rides first, unmetered. Or run Tinker locally with Ollama, offline and private.",
              badge: "Every plan",
            },
          ].map((m) => (
            <div key={m.title} className="rounded-[16px] border border-white/8 p-4">
              <div className="flex items-center justify-between gap-2">
                <m.icon size={20} className="text-gold" aria-hidden />
                <span className="rounded-full border border-gold/30 bg-gold/10 px-2.5 py-0.5 text-[11px] font-semibold text-cream">
                  {m.badge}
                </span>
              </div>
              <h3 className="mt-3 font-display text-[15px] font-bold text-cream">
                {m.title}
              </h3>
              <p className="mt-1 text-[13px] leading-relaxed text-sand">{m.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Minute meters ─────────────────────────────────────── */}
      <section className="mt-14" aria-label="Pilot and Koloqua minutes by plan">
        <h2 className="text-center font-display text-[26px] font-bold text-cream">
          Minutes that do the work
        </h2>
        <p className="mx-auto mt-2 max-w-[600px] text-center text-[14px] leading-relaxed text-sand">
          Pilot drives your Windows computer with your approval at every
          risky step. Koloqua turns your voice into clean text. Both reset
          daily — credits cover the days you need more.
        </p>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {ORDER.map((id) => {
            const plan = PLANS[id];
            return (
              <div
                key={id}
                className={`rounded-[18px] border p-5 ${
                  id === "pro"
                    ? "border-gold/40 bg-gradient-to-b from-gold/10 to-violet/10"
                    : "border-white/8 bg-elevated"
                }`}
              >
                <h3 className="font-display text-[15px] font-bold text-cream">
                  {plan.name}
                </h3>
                <div className="mt-4 flex flex-col gap-4">
                  <MeterBar
                    label="Oretha Pilot"
                    value={`${plan.pilotDailyMinutes} min/day`}
                    pct={(plan.pilotDailyMinutes / PLANS.team.pilotDailyMinutes) * 100}
                    reduced={reduced}
                  />
                  <MeterBar
                    label="Koloqua dictation"
                    value={`${plan.koloquaDailyMinutes} min/day`}
                    pct={(plan.koloquaDailyMinutes / PLANS.team.koloquaDailyMinutes) * 100}
                    reduced={reduced}
                  />
                </div>
                <p className="mt-4 flex items-center gap-1.5 text-[12px] text-sand">
                  {id === "free" ? (
                    <>
                      <MonitorSmartphone size={14} aria-hidden /> Try-it minutes,
                      rolling out on Windows
                    </>
                  ) : (
                    <>
                      <Mic size={14} aria-hidden /> Your own key = unmetered
                    </>
                  )}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── Credits ───────────────────────────────────────────── */}
      <section className="mt-14" aria-label="Credits">
        <div className="text-center">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-violet/30 bg-violet/10 px-3.5 py-1.5 text-[12.5px] font-semibold text-cream">
            <Coins size={14} className="text-gold" aria-hidden />
            Credits never expire
          </p>
          <h2 className="mt-4 font-display text-[26px] font-bold text-cream">
            Heavy month? Top up, don&apos;t upgrade.
          </h2>
          <p className="mx-auto mt-2 max-w-[600px] text-[14px] leading-relaxed text-sand">
            Credits stack on any plan — even Free — and wait patiently until
            you need them.
          </p>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {CREDIT_PACKS.map((pack) => (
            <article
              key={pack.id}
              className={`flex flex-col rounded-[18px] border p-5 ${
                pack.id === "builder"
                  ? "border-gold/40 bg-gradient-to-b from-gold/10 to-violet/10"
                  : "border-white/8 bg-elevated"
              }`}
            >
              <h3 className="font-display text-[16px] font-bold text-cream">
                {pack.name}
              </h3>
              <p className="mt-2 font-display text-[34px] font-bold leading-none text-cream">
                {pack.credits.toLocaleString()}
                <span className="text-[13px] font-medium text-sand"> credits</span>
              </p>
              <p className="mt-1.5 text-[13px] text-sand">
                ${pack.usd} · {pack.tagline}
              </p>
              <div className="mt-4">
                <MeterBar
                  label="Pack size"
                  value={`${pack.credits.toLocaleString()} credits`}
                  pct={(pack.credits / 1000) * 100}
                  reduced={reduced}
                />
              </div>
              <p className="mt-5 text-center text-[12.5px] font-medium text-sand">
                {checkoutOpen
                  ? "Available at checkout — rolling out"
                  : "Rolling out with billing"}
              </p>
            </article>
          ))}
        </div>
        <div className="mx-auto mt-5 max-w-[720px] rounded-[18px] border border-white/8 bg-elevated p-5">
          <h3 className="font-display text-[15px] font-bold text-cream">
            What credits buy
          </h3>
          <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {CREDIT_BURN.map((b) => (
              <li
                key={b.action}
                className="flex items-center justify-between gap-3 rounded-[12px] border border-white/8 px-3.5 py-2.5 text-[13px]"
              >
                <span className="text-sand">{b.action}</span>
                <span className="shrink-0 font-display font-bold text-cream">
                  {b.rate}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12px] leading-snug text-sand">
            Launch burn rates. If they ever change, credits already bought
            keep the rate you bought them at.
          </p>
        </div>
      </section>

      {/* ── Specialist agents ─────────────────────────────────── */}
      <section className="mt-14" aria-label="Specialist agents">
        <div className="text-center">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-gold/30 bg-gold/10 px-3.5 py-1.5 text-[12.5px] font-semibold text-cream">
            <Bot size={14} className="text-gold" aria-hidden />
            Hire a worker, not a chatbot
          </p>
          <h2 className="mt-4 font-display text-[26px] font-bold text-cream">
            Specialist agents, $9 each
          </h2>
          <p className="mx-auto mt-2 max-w-[620px] text-[14px] leading-relaxed text-sand">
            Pre-built agents with real job titles. Pro includes 2, Team
            includes all 4 — or add any of them to Free for $9/month each.
          </p>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SPECIALIST_AGENTS.map((agent) => {
            const Icon = AGENT_ICONS[agent.id] ?? Bot;
            return (
              <article
                key={agent.id}
                className="group flex flex-col rounded-[18px] border border-white/8 bg-elevated p-5 transition hover:border-gold/40 hover:shadow-[0_0_28px_rgba(124,92,255,0.18)] motion-reduce:transition-none"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-gradient-to-br from-gold/20 to-violet/20">
                    <Icon size={20} className="text-gold" aria-hidden />
                  </span>
                  <span className="rounded-full border border-violet/30 bg-violet/10 px-2.5 py-0.5 text-[11px] font-semibold text-cream">
                    Rolling out
                  </span>
                </div>
                <h3 className="mt-4 font-display text-[16px] font-bold text-cream">
                  {agent.name}
                </h3>
                <p className="mt-1 flex-1 text-[13px] leading-relaxed text-sand">
                  {agent.job}
                </p>
                <p className="mt-4 font-display text-[20px] font-bold text-cream">
                  ${agent.monthlyUsd}
                  <span className="text-[12.5px] font-medium text-sand">
                    {" "}
                    / agent / month
                  </span>
                </p>
                <p className="mt-1 text-[12px] text-sand">
                  Included in Team · 2 included in Pro
                </p>
              </article>
            );
          })}
        </div>
      </section>

      {/* ── Africa-first + BYOK strip ─────────────────────────── */}
      <section className="mt-14 grid gap-4 md:grid-cols-2" aria-label="Africa-first and bring your own key">
        <div className="rounded-[18px] border border-gold/30 bg-gradient-to-b from-gold/10 to-transparent p-6">
          <Plug size={20} className="text-gold" aria-hidden />
          <h2 className="mt-3 font-display text-[17px] font-bold text-cream">
            Built Africa-first
          </h2>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-sand">
            Pro is $12 because our people shouldn&apos;t pay a $20 global
            price for the same power. Mobile-money payment is{" "}
            <strong className="text-cream">coming soon</strong>, with
            regional pricing alongside it.
          </p>
        </div>
        <div className="rounded-[18px] border border-violet/30 bg-gradient-to-b from-violet/10 to-transparent p-6">
          <KeyRound size={20} className="text-violet" aria-hidden />
          <h2 className="mt-3 font-display text-[17px] font-bold text-cream">
            Bring your own key, pay less
          </h2>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-sand">
            Your key rides first on every plan and isn&apos;t metered by
            Oretha. On Pro it drops your price to{" "}
            <strong className="text-cream">$8/month</strong> — your runs,
            your provider, our crew.
          </p>
        </div>
      </section>

      {/* ── Comparison table ──────────────────────────────────── */}
      <section className="mt-14" aria-label="Full comparison">
        <h2 className="text-center font-display text-[26px] font-bold text-cream">
          Compare every plan
        </h2>
        <div className="mt-6 overflow-x-auto rounded-[18px] border border-white/8">
          <table className="w-full min-w-[560px] border-collapse bg-elevated text-left text-[13.5px]">
            <thead className="sticky top-0">
              <tr className="border-b border-white/10 bg-elevated">
                <th scope="col" className="px-4 py-3.5 font-display font-bold text-cream">
                  Feature
                </th>
                {ORDER.map((id) => (
                  <th
                    key={id}
                    scope="col"
                    className={`px-4 py-3.5 font-display font-bold ${
                      id === "pro" ? "text-gold" : "text-cream"
                    }`}
                  >
                    {PLANS[id].name}
                    <span className="block text-[12px] font-medium text-sand">
                      ${PLANS[id].monthlyUsd}/mo{PLANS[id].perSeat ? "/seat" : ""}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COMPARISON.map((row, i) => (
                <tr
                  key={row.label}
                  className={i % 2 ? "bg-white/[0.02]" : ""}
                >
                  <th scope="row" className="px-4 py-3 font-medium text-cream">
                    {row.label}
                  </th>
                  <td className="px-4 py-3"><Cell v={row.free} /></td>
                  <td className="px-4 py-3"><Cell v={row.pro} /></td>
                  <td className="px-4 py-3"><Cell v={row.team} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[12.5px] text-sand">
          <ShieldCheck size={14} className="text-gold" aria-hidden />
          Passkeys on every plan. Your data stays yours — export or delete
          anytime.
        </p>
      </section>

      {/* ── FAQ ───────────────────────────────────────────────── */}
      <section className="mx-auto mt-14 max-w-[760px]" aria-label="Pricing questions">
        <h2 className="text-center font-display text-[26px] font-bold text-cream">
          Questions, answered plainly
        </h2>
        <div className="mt-6 flex flex-col gap-2.5">
          {FAQ.map((item, i) => {
            const open = openFaq === i;
            return (
              <div
                key={item.q}
                className="rounded-[16px] border border-white/8 bg-elevated"
              >
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenFaq(open ? null : i)}
                  className="flex min-h-[52px] w-full items-center justify-between gap-3 px-5 py-3 text-left font-display text-[15px] font-semibold text-cream"
                >
                  {item.q}
                  <ChevronDown
                    size={18}
                    aria-hidden
                    className={`shrink-0 text-gold transition-transform motion-reduce:transition-none ${
                      open ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {open ? (
                  <p className="px-5 pb-5 text-[13.5px] leading-relaxed text-sand">
                    {item.a}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* ── Final CTA ─────────────────────────────────────────── */}
      <section className="mt-14 rounded-[22px] bg-gradient-to-r from-gold/15 via-violet/15 to-gold/15 p-[1.5px]">
        <div className="rounded-[21px] bg-canvas px-6 py-10 text-center">
          <h2 className="font-display text-[28px] font-bold leading-tight text-cream sm:text-[34px]">
            Start free today.
            <br />
            <span className="bg-gradient-to-r from-gold to-violet bg-clip-text text-transparent">
              Upgrade when it earns it.
            </span>
          </h2>
          <p className="mx-auto mt-3 max-w-[540px] text-[14.5px] leading-relaxed text-sand">
            Your crew, your connectors, your voice, your computer — one
            honest price, built Africa-first.
          </p>
          <div className="mx-auto mt-7 flex max-w-[420px] flex-col gap-3 sm:flex-row sm:justify-center">
            <Link
              href="/signup"
              className="flex min-h-[52px] flex-1 items-center justify-center rounded-[14px] bg-gradient-to-r from-gold to-violet px-6 font-display text-[15px] font-bold text-canvas transition active:scale-[0.98] motion-reduce:transition-none"
            >
              Start free
            </Link>
            <Link
              href="/welcome"
              className="flex min-h-[52px] flex-1 items-center justify-center rounded-[14px] border border-white/14 px-6 font-display text-[15px] font-semibold text-cream transition hover:bg-white/5"
            >
              See Oretha in action
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
