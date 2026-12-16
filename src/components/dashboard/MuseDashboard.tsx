"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CalendarDays,
  Check,
  ChevronDown,
  Coins,
  Leaf,
  Plus,
  Sprout,
  Target,
  Trash2,
  TrendingUp,
} from "lucide-react";
import {
  GARDEN_PHASES,
  LEAD_STATUSES,
  MAX_DAILY_COINS,
  MUSE_AREAS,
  MUSE_BLOCKS,
  MUSE_PILLARS,
  SETUP_QUESTIONS,
  formatDollars,
  localDateKey,
  type SetupAnswers,
} from "@/lib/museDashboard";

/* Signed-in Muse Dashboard. All data is the account's own, loaded from
 * /api/muse-dashboard. New accounts see honest empty states — nothing
 * is pre-filled as if it were real. Coins (routine score) and profit
 * (bank-verified dollars) are kept visibly separate everywhere. */

type Entry = {
  id: string;
  date: string;
  kind: string;
  note: string;
  amountCents: number | null;
  bankVerified: boolean;
};
type Lead = {
  id: string;
  name: string;
  type: string;
  status: string;
  valueCents: number | null;
  notes: string;
};
type Desk = { key: string; label: string; focus: string; notes: string };
type State = {
  today: string;
  profile: {
    setupAnswers: SetupAnswers;
    setupCompletedAt: string | null;
    setupSkippedAt: string | null;
    gardenPhase: string;
    seasonStartedOn: string | null;
  };
  garden: {
    coins: number;
    level: {
      name: string;
      nextName: string | null;
      coinsToNext: number;
      progress: number;
    };
    todayBlocks: { blockKey: string; completed: boolean; coinsAwarded: number }[];
  };
  scores: Record<string, { score: number; date: string }>;
  entries: Entry[];
  scoreboard: {
    hits: number;
    misses: number;
    verifiedProfitCents: number;
    pendingProfitCents: number;
  };
  leads: Lead[];
  rules: { id: string; text: string }[];
  desks: Desk[];
};

const card =
  "rounded-[20px] border border-white/10 bg-elevated/80 p-4 sm:p-5";
const input =
  "min-h-11 w-full rounded-[12px] border border-white/12 bg-canvas/60 px-3 py-2 text-[14px] text-cream placeholder:text-sand/70 outline-none focus:border-gold/60";
const goldBtn =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-gold px-5 py-2 text-[14px] font-bold text-canvas transition active:scale-[0.98] disabled:opacity-50";
const ghostBtn =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/15 px-4 py-2 text-[13px] font-semibold text-cream transition active:scale-[0.98] disabled:opacity-50";

function monthRange(month: Date) {
  const from = localDateKey(new Date(month.getFullYear(), month.getMonth(), 1));
  const to = localDateKey(new Date(month.getFullYear(), month.getMonth() + 1, 0));
  return { from, to };
}

async function api(path: string, init?: RequestInit) {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

export function MuseDashboard() {
  const searchParams = useSearchParams();
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [setupOpen, setSetupOpen] = useState(false);
  const [answers, setAnswers] = useState<SetupAnswers>({});
  const [scoreDraft, setScoreDraft] = useState<Record<string, number>>({});
  const [entryForm, setEntryForm] = useState({
    kind: "hit",
    date: localDateKey(),
    note: "",
    amount: "",
    bankVerified: false,
  });
  const [leadForm, setLeadForm] = useState({ name: "", type: "", value: "", notes: "" });
  const [rulesDraft, setRulesDraft] = useState("");
  const [deskDrafts, setDeskDrafts] = useState<Record<string, { focus: string; notes: string }>>({});

  const load = useCallback(async (m: Date) => {
    const { from, to } = monthRange(m);
    const data = (await api(`/api/muse-dashboard?from=${from}&to=${to}`)) as State;
    setState(data);
    setAnswers(data.profile.setupAnswers ?? {});
    setScoreDraft(
      Object.fromEntries(MUSE_AREAS.map((a) => [a.key, data.scores[a.key]?.score ?? 50])),
    );
    setRulesDraft(data.rules.map((r) => r.text).join("\n"));
    setDeskDrafts(
      Object.fromEntries(data.desks.map((d) => [d.key, { focus: d.focus, notes: d.notes }])),
    );
    if (searchParams.get("setup") === "1") setSetupOpen(true);
    else if (!data.profile.setupCompletedAt && !data.profile.setupSkippedAt) setSetupOpen(true);
  }, [searchParams]);

  useEffect(() => {
    load(month).catch((e) => setError(e instanceof Error ? e.message : "Couldn't load."));
    // month changes reload through changeMonth; initial load only here
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run(fn: () => Promise<void>, okMessage?: string) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      if (okMessage) setNotice(okMessage);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function changeMonth(delta: number) {
    const next = new Date(month.getFullYear(), month.getMonth() + delta, 1);
    setMonth(next);
    await run(async () => load(next));
  }

  const todayDone = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const b of state?.garden.todayBlocks ?? []) map.set(b.blockKey, b.completed);
    return map;
  }, [state]);
  const todayCoins = MUSE_BLOCKS.filter((b) => todayDone.get(b.key)).reduce(
    (sum, b) => sum + b.coins,
    0,
  );

  if (!state) {
    return (
      <main className="pad-safe-top mx-auto w-full max-w-[75rem] px-4 pt-6">
        <div className={card}>
          <p className="text-[14px] leading-relaxed text-sand">
            {error ?? "Loading your dashboard…"}
          </p>
          {error && (
            <button
              type="button"
              className={`${goldBtn} mt-4`}
              onClick={() => {
                setError(null);
                load(month).catch((e) =>
                  setError(e instanceof Error ? e.message : "Couldn't load."),
                );
              }}
            >
              Try again
            </button>
          )}
        </div>
      </main>
    );
  }

  const monthLabel = month.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  return (
    <main className="@container pad-safe-top mx-auto flex w-full max-w-[75rem] flex-col gap-5 px-4 pb-6 pt-4 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.14em] text-gold">
            <Sprout size={15} /> Muse Dashboard
          </p>
          <h1 className="mt-1 font-display text-[28px] font-bold leading-tight text-cream sm:text-[34px]">
            {state.profile.setupAnswers.mainFocus || "Your season, at a glance."}
          </h1>
          <p className="mt-1 max-w-[42rem] text-[13.5px] leading-relaxed text-sand">
            Saved to your account. Coins score your routine; profit counts only
            bank-verified dollars. The two never mix.
          </p>
        </div>
        <button type="button" className={ghostBtn} onClick={() => setSetupOpen((v) => !v)}>
          {state.profile.setupCompletedAt ? "Re-run setup" : "Set up my dashboard"}
        </button>
      </header>

      {error && (
        <p role="alert" className="rounded-[14px] border border-red-400/40 bg-red-500/10 px-4 py-3 text-[13.5px] text-cream">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-[14px] border border-gold/40 bg-gold/10 px-4 py-3 text-[13.5px] text-cream">
          {notice}
        </p>
      )}

      {setupOpen && (
        <section className={card} aria-label="Dashboard setup">
          <h2 className="font-display text-[19px] font-bold text-cream">
            Seven questions. Your answers shape this page.
          </h2>
          <p className="mt-1 text-[13px] text-sand">
            Skip anything. You can re-run this anytime from here or your profile.
          </p>
          <div className="mt-4 grid gap-4 @2xl:grid-cols-2">
            {SETUP_QUESTIONS.map((q, i) => (
              <label key={q.key} className="block">
                <span className="text-[13.5px] font-semibold text-cream">
                  {i + 1}. {q.label}
                </span>
                <span className="mb-1.5 block text-[12px] text-sand">{q.hint}</span>
                {q.key === "gardenPhase" ? (
                  <select
                    className={input}
                    value={answers.gardenPhase ?? state.profile.gardenPhase}
                    onChange={(e) => setAnswers((a) => ({ ...a, gardenPhase: e.target.value }))}
                  >
                    {GARDEN_PHASES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    className={input}
                    value={answers[q.key] ?? ""}
                    maxLength={280}
                    onChange={(e) => setAnswers((a) => ({ ...a, [q.key]: e.target.value }))}
                  />
                )}
              </label>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              className={goldBtn}
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await api("/api/muse-dashboard", {
                    method: "POST",
                    body: JSON.stringify({ answers }),
                  });
                  setSetupOpen(false);
                  await load(month);
                }, "Setup saved to your account.")
              }
            >
              <Check size={16} /> Save setup
            </button>
            <button
              type="button"
              className={ghostBtn}
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await api("/api/muse-dashboard", {
                    method: "POST",
                    body: JSON.stringify({ skipped: true }),
                  });
                  setSetupOpen(false);
                  await load(month);
                })
              }
            >
              Skip for now
            </button>
          </div>
        </section>
      )}

      {/* Today at a Glance */}
      <section className={card} aria-label="Today at a glance">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-[19px] font-bold text-cream">
            <Target size={18} className="text-gold" /> Today at a Glance
          </h2>
          <span className="text-[12px] text-sand">Your scores, set by you. 0–100.</span>
        </div>
        <div className="mt-4 grid gap-4 @xl:grid-cols-2 @4xl:grid-cols-3">
          {MUSE_AREAS.map((area) => {
            const saved = state.scores[area.key];
            return (
              <div key={area.key} className="rounded-[16px] border border-white/10 bg-canvas/50 p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[14px] font-bold text-cream">{area.label}</span>
                  <span className="font-display text-[22px] font-bold text-gold">
                    {saved ? scoreDraft[area.key] : "—"}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  aria-label={`${area.label} score`}
                  className="mt-2 min-h-11 w-full accent-[#d4a017]"
                  value={scoreDraft[area.key] ?? 50}
                  onChange={(e) =>
                    setScoreDraft((d) => ({ ...d, [area.key]: Number(e.target.value) }))
                  }
                />
                <p className="text-[11.5px] text-sand">
                  {saved ? `Last saved ${saved.date}` : "Not scored yet — slide and save."}
                </p>
              </div>
            );
          })}
        </div>
        <button
          type="button"
          className={`${goldBtn} mt-4`}
          disabled={busy}
          onClick={() =>
            run(async () => {
              await api("/api/muse-dashboard", {
                method: "PATCH",
                body: JSON.stringify({ scores: scoreDraft, date: state.today }),
              });
              await load(month);
            }, "Scores saved for today.")
          }
        >
          Save today&apos;s scores
        </button>
      </section>

      {/* Garden Season 2 */}
      <section className={card} aria-label="Garden season">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-display text-[19px] font-bold text-cream">
              <Leaf size={18} className="text-gold" /> Garden — Season 2
            </h2>
            <p className="mt-1 text-[13px] text-sand">
              {state.profile.seasonStartedOn
                ? `Season started ${state.profile.seasonStartedOn}.`
                : "Run setup to start your season clock."}{" "}
              Today: {todayCoins} of {MAX_DAILY_COINS} coins.
            </p>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Garden phase">
            {GARDEN_PHASES.map((phase) => (
              <button
                key={phase}
                type="button"
                aria-pressed={state.profile.gardenPhase === phase}
                className={`min-h-11 rounded-full px-4 text-[12.5px] font-bold transition active:scale-[0.98] ${
                  state.profile.gardenPhase === phase
                    ? "bg-gold text-canvas"
                    : "border border-white/15 text-cream"
                }`}
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await api("/api/muse-dashboard", {
                      method: "PATCH",
                      body: JSON.stringify({ gardenPhase: phase }),
                    });
                    await load(month);
                  })
                }
              >
                {phase}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid gap-3 @xl:grid-cols-3">
          <div className="rounded-[16px] border border-gold/30 bg-gold/10 p-4">
            <p className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-wide text-gold">
              <Coins size={15} /> Coins
            </p>
            <p className="mt-1 font-display text-[30px] font-bold text-cream">
              {state.garden.coins.toLocaleString()}
            </p>
            <p className="text-[12px] text-sand">Routine score. Not dollars.</p>
          </div>
          <div className="rounded-[16px] border border-white/10 bg-canvas/50 p-4 @xl:col-span-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-[14px] font-bold text-cream">
                Level: {state.garden.level.name}
              </p>
              <p className="text-[12px] text-sand">
                {state.garden.level.nextName
                  ? `${state.garden.level.coinsToNext.toLocaleString()} coins to ${state.garden.level.nextName}`
                  : "Top of the ladder."}
              </p>
            </div>
            <div className="mt-3 h-3 overflow-hidden rounded-full bg-white/10" aria-hidden>
              <div
                className="h-full rounded-full bg-gradient-to-r from-gold to-violet"
                style={{ width: `${Math.round(state.garden.level.progress * 100)}%` }}
              />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 @2xl:grid-cols-4">
              {MUSE_PILLARS.map((pillar) => {
                const blocks = MUSE_BLOCKS.filter((b) => b.pillar === pillar);
                const done = blocks.filter((b) => todayDone.get(b.key)).length;
                return (
                  <div key={pillar} className="rounded-[12px] border border-white/10 px-3 py-2">
                    <p className="text-[12px] font-bold text-cream">{pillar}</p>
                    <p className="text-[12px] text-sand">{done}/{blocks.length} blocks today</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-2.5 @xl:grid-cols-2 @4xl:grid-cols-4">
          {MUSE_BLOCKS.map((block) => {
            const done = Boolean(todayDone.get(block.key));
            return (
              <button
                key={block.key}
                type="button"
                aria-pressed={done}
                disabled={busy}
                className={`flex min-h-11 items-center gap-3 rounded-[14px] border px-3 py-2.5 text-left transition active:scale-[0.99] ${
                  done
                    ? "border-gold/50 bg-gold/12"
                    : "border-white/10 bg-canvas/50"
                }`}
                onClick={() =>
                  run(async () => {
                    await api("/api/muse-dashboard/blocks", {
                      method: "POST",
                      body: JSON.stringify({
                        blockKey: block.key,
                        completed: !done,
                        date: state.today,
                      }),
                    });
                    await load(month);
                  })
                }
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${
                    done ? "border-gold bg-gold text-canvas" : "border-white/25 text-transparent"
                  }`}
                >
                  <Check size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13.5px] font-semibold leading-snug text-cream">
                    {block.label}
                  </span>
                  <span className="block text-[11.5px] text-sand">
                    {block.pillar} · {block.coins} coins
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Hit & Miss + Profit */}
      <section className={card} aria-label="Hit and miss scoreboard">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-display text-[19px] font-bold text-cream">
            <TrendingUp size={18} className="text-gold" /> Hit &amp; Miss / Profit
          </h2>
          <div className="flex items-center gap-2">
            <button type="button" className={ghostBtn} onClick={() => changeMonth(-1)} aria-label="Previous month">
              ←
            </button>
            <span className="min-w-[8.5rem] text-center text-[13.5px] font-bold text-cream">
              {monthLabel}
            </span>
            <button type="button" className={ghostBtn} onClick={() => changeMonth(1)} aria-label="Next month">
              →
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 @3xl:grid-cols-4">
          <ScoreStat label="Hits" value={String(state.scoreboard.hits)} />
          <ScoreStat label="Misses" value={String(state.scoreboard.misses)} />
          <ScoreStat
            label="Verified profit"
            value={formatDollars(state.scoreboard.verifiedProfitCents)}
            sub="Bank-verified dollars only"
          />
          <ScoreStat
            label="Pending profit"
            value={formatDollars(state.scoreboard.pendingProfitCents)}
            sub="Not counted until verified"
          />
        </div>

        <div className="no-scrollbar -mx-4 mt-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-1 sm:-mx-5 sm:px-5">
          <CalendarPanel
            title="Hit & Miss calendar"
            month={month}
            entries={state.entries.filter((e) => e.kind !== "profit")}
            today={state.today}
          />
          <CalendarPanel
            title="Profit calendar"
            month={month}
            entries={state.entries.filter((e) => e.kind === "profit")}
            today={state.today}
            profit
          />
        </div>
        <p className="mt-2 flex items-center gap-1.5 text-[12px] text-sand">
          <CalendarDays size={14} /> Swipe between calendars. Profit shows dollars;
          coins stay in the Garden.
        </p>

        <form
          className="mt-4 grid gap-3 rounded-[16px] border border-white/10 bg-canvas/50 p-4 @3xl:grid-cols-[10rem_10rem_1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await api("/api/muse-dashboard/entries", {
                method: "POST",
                body: JSON.stringify({
                  kind: entryForm.kind,
                  date: entryForm.date,
                  note: entryForm.note,
                  amount: entryForm.amount ? Number(entryForm.amount) : undefined,
                  bankVerified: entryForm.bankVerified,
                }),
              });
              setEntryForm((f) => ({ ...f, note: "", amount: "", bankVerified: false }));
              await load(month);
            }, "Entry saved.");
          }}
        >
          <label className="block">
            <span className="mb-1 block text-[12px] font-bold text-cream">Type</span>
            <select
              className={input}
              value={entryForm.kind}
              onChange={(e) => setEntryForm((f) => ({ ...f, kind: e.target.value }))}
            >
              <option value="hit">Hit</option>
              <option value="miss">Miss</option>
              <option value="profit">Profit</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] font-bold text-cream">Date</span>
            <input
              type="date"
              className={input}
              value={entryForm.date}
              onChange={(e) => setEntryForm((f) => ({ ...f, date: e.target.value }))}
            />
          </label>
          {entryForm.kind === "profit" ? (
            <div className="grid gap-3 @xl:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[12px] font-bold text-cream">Amount ($)</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  className={input}
                  value={entryForm.amount}
                  onChange={(e) => setEntryForm((f) => ({ ...f, amount: e.target.value }))}
                  placeholder="0.00"
                />
              </label>
              <label className="flex min-h-11 items-center gap-3 self-end rounded-[12px] border border-white/12 px-3 py-2">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-[#d4a017]"
                  checked={entryForm.bankVerified}
                  onChange={(e) =>
                    setEntryForm((f) => ({ ...f, bankVerified: e.target.checked }))
                  }
                />
                <span className="text-[13px] font-semibold text-cream">
                  Bank-verified
                </span>
              </label>
            </div>
          ) : (
            <label className="block">
              <span className="mb-1 block text-[12px] font-bold text-cream">What happened?</span>
              <input
                className={input}
                value={entryForm.note}
                maxLength={280}
                onChange={(e) => setEntryForm((f) => ({ ...f, note: e.target.value }))}
                placeholder={entryForm.kind === "hit" ? "Name the win" : "Name it plainly"}
              />
            </label>
          )}
          <button type="submit" className={`${goldBtn} self-end`} disabled={busy}>
            <Plus size={16} /> Add
          </button>
          {entryForm.kind === "profit" && (
            <label className="block @3xl:col-span-4">
              <span className="mb-1 block text-[12px] font-bold text-cream">Note (optional)</span>
              <input
                className={input}
                value={entryForm.note}
                maxLength={280}
                onChange={(e) => setEntryForm((f) => ({ ...f, note: e.target.value }))}
                placeholder="Where it came from"
              />
            </label>
          )}
        </form>

        {state.entries.length === 0 ? (
          <p className="mt-4 rounded-[14px] border border-dashed border-white/15 p-4 text-center text-[13px] text-sand">
            Nothing logged this month yet. Add your first hit, miss, or verified
            profit above — honest entries only.
          </p>
        ) : (
          <ul className="mt-4 flex flex-col gap-2">
            {state.entries.slice(0, 12).map((entry) => (
              <li
                key={entry.id}
                className="flex min-h-11 items-center gap-3 rounded-[12px] border border-white/10 bg-canvas/50 px-3 py-2"
              >
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ${
                    entry.kind === "hit"
                      ? "bg-gold/15 text-gold"
                      : entry.kind === "miss"
                        ? "bg-white/10 text-cream"
                        : "bg-violet/20 text-cream"
                  }`}
                >
                  {entry.kind}
                </span>
                <span className="min-w-0 flex-1 text-[13px] text-cream">
                  {entry.kind === "profit"
                    ? `${formatDollars(entry.amountCents ?? 0)}${entry.bankVerified ? " · verified" : " · pending"}${entry.note ? ` — ${entry.note}` : ""}`
                    : entry.note}
                  <span className="block text-[11.5px] text-sand">{entry.date}</span>
                </span>
                <button
                  type="button"
                  aria-label="Delete entry"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sand transition hover:text-cream"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await api(`/api/muse-dashboard/entries?id=${entry.id}`, {
                        method: "DELETE",
                      });
                      await load(month);
                    })
                  }
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Lead Board */}
      <section className={card} aria-label="Lead board">
        <h2 className="font-display text-[19px] font-bold text-cream">Lead Board</h2>
        <p className="mt-1 text-[13px] text-sand">
          People and deals you are actually working. A lead is closed when it pays.
        </p>
        <form
          className="mt-4 grid gap-3 rounded-[16px] border border-white/10 bg-canvas/50 p-4 @3xl:grid-cols-[1fr_10rem_10rem_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await api("/api/muse-dashboard/leads", {
                method: "POST",
                body: JSON.stringify({
                  name: leadForm.name,
                  type: leadForm.type,
                  value: leadForm.value ? Number(leadForm.value) : undefined,
                  notes: leadForm.notes,
                }),
              });
              setLeadForm({ name: "", type: "", value: "", notes: "" });
              await load(month);
            }, "Lead added.");
          }}
        >
          <label className="block">
            <span className="mb-1 block text-[12px] font-bold text-cream">Name</span>
            <input
              className={input}
              value={leadForm.name}
              maxLength={120}
              onChange={(e) => setLeadForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Who is it?"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] font-bold text-cream">Type</span>
            <input
              className={input}
              value={leadForm.type}
              maxLength={60}
              onChange={(e) => setLeadForm((f) => ({ ...f, type: e.target.value }))}
              placeholder="Repair, deal, referral…"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] font-bold text-cream">Value ($)</span>
            <input
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              className={input}
              value={leadForm.value}
              onChange={(e) => setLeadForm((f) => ({ ...f, value: e.target.value }))}
              placeholder="Optional"
            />
          </label>
          <button type="submit" className={`${goldBtn} self-end`} disabled={busy || !leadForm.name.trim()}>
            <Plus size={16} /> Add lead
          </button>
        </form>

        {state.leads.length === 0 ? (
          <p className="mt-4 rounded-[14px] border border-dashed border-white/15 p-4 text-center text-[13px] text-sand">
            No leads yet. Add the first real one above.
          </p>
        ) : (
          <ul className="mt-4 grid gap-3 @2xl:grid-cols-2 @4xl:grid-cols-3">
            {state.leads.map((lead) => (
              <li key={lead.id} className="rounded-[16px] border border-white/10 bg-canvas/50 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-bold text-cream">{lead.name}</p>
                    <p className="text-[12px] capitalize text-sand">
                      {lead.type}
                      {lead.valueCents !== null ? ` · ${formatDollars(lead.valueCents)}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${lead.name}`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sand transition hover:text-cream"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await api(`/api/muse-dashboard/leads/${lead.id}`, { method: "DELETE" });
                        await load(month);
                      })
                    }
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                {lead.notes && <p className="mt-2 text-[13px] leading-relaxed text-sand">{lead.notes}</p>}
                <label className="mt-3 block">
                  <span className="mb-1 block text-[12px] font-bold text-cream">Status</span>
                  <select
                    className={input}
                    value={lead.status}
                    disabled={busy}
                    onChange={(e) =>
                      run(async () => {
                        await api(`/api/muse-dashboard/leads/${lead.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({ status: e.target.value }),
                        });
                        await load(month);
                      })
                    }
                  >
                    {LEAD_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Desks */}
      <section className={card} aria-label="Desks">
        <h2 className="font-display text-[19px] font-bold text-cream">Your Desks</h2>
        <p className="mt-1 text-[13px] text-sand">
          One focus and your notes per desk. Open a desk, write the next move, save.
        </p>
        <div className="mt-4 grid gap-3 @3xl:grid-cols-2">
          {state.desks.map((desk) => {
            const draft = deskDrafts[desk.key] ?? { focus: "", notes: "" };
            return (
              <details key={desk.key} className="group rounded-[16px] border border-white/10 bg-canvas/50">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0">
                    <span className="block text-[15px] font-bold text-cream">{desk.label}</span>
                    <span className="block truncate text-[12px] text-sand">
                      {desk.focus || "No focus set yet."}
                    </span>
                  </span>
                  <ChevronDown size={18} className="shrink-0 text-gold transition group-open:rotate-180" />
                </summary>
                <div className="flex flex-col gap-3 border-t border-white/10 px-4 py-4">
                  <label className="block">
                    <span className="mb-1 block text-[12px] font-bold text-cream">Current focus</span>
                    <input
                      className={input}
                      value={draft.focus}
                      maxLength={280}
                      onChange={(e) =>
                        setDeskDrafts((d) => ({
                          ...d,
                          [desk.key]: { ...draft, focus: e.target.value },
                        }))
                      }
                      placeholder="The one thing this desk is pushing"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[12px] font-bold text-cream">Notes</span>
                    <textarea
                      className={`${input} min-h-24 resize-y`}
                      value={draft.notes}
                      maxLength={4000}
                      onChange={(e) =>
                        setDeskDrafts((d) => ({
                          ...d,
                          [desk.key]: { ...draft, notes: e.target.value },
                        }))
                      }
                      placeholder="Next moves, links, reminders…"
                    />
                  </label>
                  <button
                    type="button"
                    className={`${goldBtn} self-start`}
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await api("/api/muse-dashboard/desks", {
                          method: "PUT",
                          body: JSON.stringify({ deskKey: desk.key, ...draft }),
                        });
                        await load(month);
                      }, `${desk.label} saved.`)
                    }
                  >
                    Save desk
                  </button>
                </div>
              </details>
            );
          })}
        </div>
      </section>

      {/* Standing Rules */}
      <section className={card} aria-label="Standing rules">
        <h2 className="font-display text-[19px] font-bold text-cream">Standing Rules</h2>
        <p className="mt-1 text-[13px] text-sand">
          The rules that do not move. One per line.
        </p>
        {state.rules.length > 0 && (
          <ol className="mt-4 flex flex-col gap-2">
            {state.rules.map((rule, i) => (
              <li
                key={rule.id}
                className="flex min-h-11 items-center gap-3 rounded-[12px] border border-gold/25 bg-gold/8 px-3 py-2 text-[14px] font-semibold text-cream"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gold text-[12px] font-bold text-canvas">
                  {i + 1}
                </span>
                {rule.text}
              </li>
            ))}
          </ol>
        )}
        <label className="mt-4 block">
          <span className="mb-1 block text-[12px] font-bold text-cream">
            Edit rules — one per line
          </span>
          <textarea
            className={`${input} min-h-28 resize-y`}
            value={rulesDraft}
            onChange={(e) => setRulesDraft(e.target.value)}
            placeholder={"Money first.\nNo outreach without approval.\nRest is part of the work."}
          />
        </label>
        <button
          type="button"
          className={`${goldBtn} mt-3`}
          disabled={busy}
          onClick={() =>
            run(async () => {
              await api("/api/muse-dashboard", {
                method: "PUT",
                body: JSON.stringify({
                  rules: rulesDraft.split("\n").map((r) => r.trim()).filter(Boolean),
                }),
              });
              await load(month);
            }, "Standing rules saved.")
          }
        >
          Save rules
        </button>
        <p className="mt-4 text-[12px] leading-relaxed text-sand">
          Want the free copy-paste version instead?{" "}
          <Link href="/muse-dashboard" className="font-bold text-gold underline">
            Open the free Muse Dashboard prompt
          </Link>
          . This page is the saved-to-account version.
        </p>
      </section>
    </main>
  );
}

function ScoreStat({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-[16px] border border-white/10 bg-canvas/50 p-4">
      <p className="text-[11.5px] font-bold uppercase tracking-wide text-sand">{label}</p>
      <p className="mt-1 font-display text-[24px] font-bold leading-none text-cream">{value}</p>
      {sub && <p className="mt-1.5 text-[11.5px] leading-snug text-sand">{sub}</p>}
    </div>
  );
}

function CalendarPanel({
  title,
  month,
  entries,
  today,
  profit = false,
}: {
  title: string;
  month: Date;
  entries: Entry[];
  today: string;
  profit?: boolean;
}) {
  const year = month.getFullYear();
  const mon = month.getMonth();
  const firstDow = new Date(year, mon, 1).getDay();
  const daysInMonth = new Date(year, mon + 1, 0).getDate();
  const byDate = new Map<string, Entry[]>();
  for (const e of entries) {
    const list = byDate.get(e.date) ?? [];
    list.push(e);
    byDate.set(e.date, list);
  }
  const cells: (number | null)[] = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div className="w-[min(88vw,26rem)] shrink-0 snap-start rounded-[16px] border border-white/10 bg-canvas/50 p-4">
      <h3 className="text-[14px] font-bold text-cream">{title}</h3>
      <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[10.5px] font-bold uppercase text-sand">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
          <span key={d} className="py-1">{d}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((day, i) => {
          if (day === null) return <span key={`blank-${i}`} aria-hidden />;
          const key = localDateKey(new Date(year, mon, day));
          const dayEntries = byDate.get(key) ?? [];
          const hits = dayEntries.filter((e) => e.kind === "hit").length;
          const misses = dayEntries.filter((e) => e.kind === "miss").length;
          const profitCents = dayEntries
            .filter((e) => e.bankVerified)
            .reduce((sum, e) => sum + (e.amountCents ?? 0), 0);
          const pending = dayEntries.some((e) => !e.bankVerified);
          return (
            <div
              key={key}
              className={`flex min-h-11 flex-col items-center justify-center rounded-[10px] border px-0.5 py-1 ${
                key === today ? "border-gold/70 bg-gold/12" : "border-white/8"
              }`}
              title={dayEntries.map((e) => e.note || e.kind).join("; ")}
            >
              <span className="text-[12px] font-bold text-cream">{day}</span>
              {profit ? (
                <span className="text-[9.5px] font-semibold leading-tight text-gold">
                  {profitCents > 0
                    ? formatDollars(profitCents)
                    : pending
                      ? "pending"
                      : ""}
                </span>
              ) : (
                <span className="text-[9.5px] font-semibold leading-tight text-sand">
                  {hits > 0 ? `${hits}H` : ""}
                  {hits > 0 && misses > 0 ? " " : ""}
                  {misses > 0 ? `${misses}M` : ""}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
