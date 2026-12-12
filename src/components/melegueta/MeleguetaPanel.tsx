"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  History,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import {
  OWASP_LLM_CATEGORIES,
  REDTEAM_SEVERITIES,
  REDTEAM_STATUSES,
} from "@/lib/redteam";

type Finding = {
  id: string;
  title: string;
  category: string;
  severity: string;
  status: string;
  owner: string | null;
  source: string;
  evidenceSummary: string;
  scanRunId: string | null;
  retestOfId: string | null;
  createdAt: string;
  updatedAt: string;
};

type ScanRun = {
  id: string;
  tool: string;
  status: string;
  summary: string;
  totalCount: number;
  passedCount: number;
  failedCount: number;
  startedAt: string;
  finishedAt: string | null;
};

type PanelData = {
  findings: Finding[];
  scans: ScanRun[];
  lastRunByTool: Record<string, ScanRun | null>;
  counts: {
    open: number;
    retest: number;
    fixed: number;
    acceptedRisk: number;
    criticalHighOpen: number;
  };
};

const TOOL_CARDS = [
  { tool: "promptfoo", label: "Promptfoo CI gate", note: "Runs on pull requests against Oretha staging." },
  { tool: "garak", label: "garak scheduled scan", note: "Broad scheduled sweep of Oretha staging." },
  { tool: "augustus", label: "Augustus scheduled scan", note: "Deep scheduled sweep of Oretha staging." },
] as const;

const SEVERITY_STYLE: Record<string, string> = {
  critical: "bg-red-500/20 text-red-200 border-red-400/40",
  high: "bg-orange-500/20 text-orange-200 border-orange-400/40",
  medium: "bg-[#d4a017]/20 text-[#f3cd6b] border-[#d4a017]/50",
  low: "bg-[#7c5cff]/20 text-[#c4b5fd] border-[#7c5cff]/50",
  info: "bg-white/10 text-cream border-white/25",
};

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString();
}

const selectClass =
  "min-h-11 rounded-xl border border-white/20 bg-[#171613] px-3 text-sm text-cream";
const inputClass =
  "min-h-11 w-full rounded-xl border border-white/20 bg-[#171613] px-3 text-sm text-cream placeholder:text-sand";

export function MeleguetaPanel() {
  const [data, setData] = useState<PanelData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [severity, setSeverity] = useState("all");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    title: "",
    category: OWASP_LLM_CATEGORIES[0] as string,
    severity: "medium",
    owner: "",
    evidenceSummary: "",
  });

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/melegueta", { cache: "no-store" });
      if (!res.ok) throw new Error("load failed");
      setData((await res.json()) as PanelData);
      setError(null);
    } catch {
      setError("Could not load findings. Check the database migration has run, then refresh.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const findings = useMemo(() => {
    if (!data) return [];
    return data.findings.filter(
      (f) =>
        (severity === "all" || f.severity === severity) &&
        (category === "all" || f.category === category) &&
        (status === "all" || f.status === status),
    );
  }, [data, severity, category, status]);

  const selected = data?.findings.find((f) => f.id === selectedId) ?? null;
  const retestQueue = data?.findings.filter((f) => f.status === "retest") ?? [];

  async function transition(finding: Finding, nextStatus: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/melegueta/findings/${finding.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) throw new Error("update failed");
      await load();
    } catch {
      setError("Could not update that finding. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function addFinding() {
    if (!form.title.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/melegueta/findings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, source: "manual", status: "open" }),
      });
      if (!res.ok) throw new Error("create failed");
      setForm({ ...form, title: "", owner: "", evidenceSummary: "" });
      setShowAdd(false);
      await load();
    } catch {
      setError("Could not add that finding. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative z-10 mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8">
      <header className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#f3cd6b]">
          Internal security
        </p>
        <h1 className="mt-1 text-3xl font-bold text-cream">Melegueta red team</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-sand">
          Defensive testing that hardens Oretha itself. Findings from our own
          scanners, tracked to fixed and retested.
        </p>
      </header>

      <div
        role="note"
        className="glass-card mb-5 flex items-start gap-3 rounded-2xl border border-[#d4a017]/50 p-4"
      >
        <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[#f3cd6b]" aria-hidden />
        <p className="text-sm font-semibold leading-6 text-cream">
          Scope locked: Oretha staging only. No arbitrary targets.
          <span className="block font-normal text-sand">
            There is no target field here by design — probes only ever run
            against Oretha&apos;s own staging endpoints.
          </span>
        </p>
      </div>

      {error && (
        <p role="alert" className="mb-5 rounded-2xl border border-red-400/40 bg-red-500/15 p-4 text-sm text-red-100">
          {error}
        </p>
      )}

      <section aria-label="Counts" className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          ["Open", data?.counts.open],
          ["Critical / high open", data?.counts.criticalHighOpen],
          ["In retest queue", data?.counts.retest],
          ["Fixed", data?.counts.fixed],
          ["Accepted risk", data?.counts.acceptedRisk],
        ].map(([label, value]) => (
          <div key={label} className="glass-card rounded-2xl p-4">
            <p className="text-2xl font-bold text-cream">{value ?? "—"}</p>
            <p className="mt-1 text-xs font-medium text-sand">{label}</p>
          </div>
        ))}
      </section>

      <section aria-label="Scanners" className="mb-5 grid gap-3 md:grid-cols-3">
        {TOOL_CARDS.map(({ tool, label, note }) => {
          const run = data?.lastRunByTool[tool] ?? null;
          return (
            <article key={tool} className="glass-card rounded-2xl p-4">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-5 w-5 text-[#f3cd6b]" aria-hidden />
                <h2 className="text-base font-semibold text-cream">{label}</h2>
              </div>
              <p className="mt-2 text-sm leading-6 text-sand">{note}</p>
              {run ? (
                <p className="mt-3 text-sm text-cream">
                  Last run {fmtDate(run.finishedAt ?? run.startedAt)} ·{" "}
                  {run.passedCount} passed · {run.failedCount} failed · {run.status}
                </p>
              ) : (
                <p className="mt-3 text-sm text-sand">
                  No run imported yet. First staging scan is an owner step.
                </p>
              )}
            </article>
          );
        })}
      </section>

      <section className="glass-card mb-5 rounded-2xl p-4" aria-label="Finding filters">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-sand">
            Severity
            <select aria-label="Filter by severity" className={selectClass} value={severity} onChange={(e) => setSeverity(e.target.value)}>
              <option value="all">All severities</option>
              {REDTEAM_SEVERITIES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-sand">
            Category
            <select aria-label="Filter by category" className={selectClass} value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="all">All categories</option>
              {OWASP_LLM_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-sand">
            Status
            <select aria-label="Filter by status" className={selectClass} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">All statuses</option>
              {REDTEAM_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/25 px-4 text-sm font-semibold text-cream"
          >
            <RefreshCw className="h-4 w-4" aria-hidden /> Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#d4a017] px-4 text-sm font-bold text-[#171613]"
          >
            <Plus className="h-4 w-4" aria-hidden /> Add finding
          </button>
        </div>

        {showAdd && (
          <form
            className="mt-4 grid gap-3 md:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              void addFinding();
            }}
          >
            <label className="flex flex-col gap-1 text-xs font-semibold text-sand">
              Title
              <input className={inputClass} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-sand">
              Category
              <select className={selectClass} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {OWASP_LLM_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-sand">
              Severity
              <select className={selectClass} value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
                {REDTEAM_SEVERITIES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-sand">
              Owner (optional)
              <input className={inputClass} value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-sand md:col-span-2">
              Evidence summary (no secrets or personal data — it is cleaned on save)
              <textarea
                className={`${inputClass} min-h-24 py-3`}
                value={form.evidenceSummary}
                onChange={(e) => setForm({ ...form, evidenceSummary: e.target.value })}
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 rounded-xl bg-[#d4a017] px-4 text-sm font-bold text-[#171613] disabled:opacity-60 md:col-span-2"
            >
              Save finding
            </button>
          </form>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]">
        <section aria-label="Findings" className="glass-card rounded-2xl p-4">
          <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold text-cream">
            <ShieldCheck className="h-5 w-5 text-[#f3cd6b]" aria-hidden /> Findings
          </h2>
          {!data && !error && <p className="text-sm text-sand">Loading…</p>}
          {data && findings.length === 0 && (
            <p className="text-sm leading-6 text-sand">
              No findings match. An empty panel is the honest starting state —
              nothing is seeded. Run the first staging scan or add a finding.
            </p>
          )}
          <ul className="grid gap-3">
            {findings.map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(f.id)}
                  aria-pressed={selectedId === f.id}
                  className="min-h-11 w-full rounded-2xl border border-white/15 bg-white/[0.04] p-4 text-left"
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full border px-2 py-0.5 text-xs font-bold ${SEVERITY_STYLE[f.severity] ?? SEVERITY_STYLE.info}`}>
                      {f.severity}
                    </span>
                    <span className="rounded-full border border-white/25 px-2 py-0.5 text-xs font-semibold text-cream">
                      {f.status}
                    </span>
                    <span className="text-xs text-sand">{f.source}</span>
                  </span>
                  <span className="mt-2 block text-base font-semibold text-cream">{f.title}</span>
                  <span className="mt-1 block text-sm text-sand">
                    {f.category} · {fmtDate(f.createdAt)}
                    {f.owner ? ` · Owner: ${f.owner}` : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <h3 className="mb-2 mt-6 flex items-center gap-2 text-base font-semibold text-cream">
            <AlertTriangle className="h-5 w-5 text-[#f3cd6b]" aria-hidden />
            Retest queue ({retestQueue.length})
          </h3>
          {retestQueue.length === 0 ? (
            <p className="text-sm text-sand">Nothing waiting for retest.</p>
          ) : (
            <ul className="grid gap-2">
              {retestQueue.map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(f.id)}
                    className="min-h-11 w-full rounded-xl border border-[#d4a017]/40 bg-[#d4a017]/10 px-4 py-3 text-left text-sm font-semibold text-cream"
                  >
                    {f.title}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside aria-label="Finding detail and run history" className="grid content-start gap-5">
          <section className="glass-card rounded-2xl p-4">
            <h2 className="mb-3 text-lg font-semibold text-cream">Detail</h2>
            {!selected ? (
              <p className="text-sm leading-6 text-sand">Pick a finding to see evidence and move its status.</p>
            ) : (
              <div>
                <p className="text-base font-semibold text-cream">{selected.title}</p>
                <dl className="mt-3 grid gap-2 text-sm">
                  <div><dt className="font-semibold text-sand">Category</dt><dd className="text-cream">{selected.category}</dd></div>
                  <div><dt className="font-semibold text-sand">Severity / status</dt><dd className="text-cream">{selected.severity} · {selected.status}</dd></div>
                  <div><dt className="font-semibold text-sand">Source</dt><dd className="text-cream">{selected.source}</dd></div>
                  <div><dt className="font-semibold text-sand">Owner</dt><dd className="text-cream">{selected.owner ?? "Unassigned"}</dd></div>
                  <div><dt className="font-semibold text-sand">Evidence summary</dt><dd className="leading-6 text-cream">{selected.evidenceSummary || "No evidence summary stored."}</dd></div>
                  <div><dt className="font-semibold text-sand">Updated</dt><dd className="text-cream">{fmtDate(selected.updatedAt)}</dd></div>
                </dl>
                <div className="mt-4 flex flex-wrap gap-2">
                  {REDTEAM_STATUSES.filter((s) => s !== selected.status).map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={busy}
                      onClick={() => void transition(selected, s)}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/25 px-3 text-sm font-semibold text-cream disabled:opacity-60"
                    >
                      {s === "fixed" && <CheckCircle2 className="h-4 w-4" aria-hidden />}
                      Move to {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="glass-card rounded-2xl p-4">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold text-cream">
              <History className="h-5 w-5 text-[#f3cd6b]" aria-hidden /> Run history
            </h2>
            {!data || data.scans.length === 0 ? (
              <p className="text-sm leading-6 text-sand">No scan runs imported yet.</p>
            ) : (
              <ul className="grid gap-3">
                {data.scans.slice(0, 20).map((run) => (
                  <li key={run.id} className="rounded-xl border border-white/15 bg-white/[0.04] p-3 text-sm">
                    <p className="font-semibold text-cream">
                      {run.tool} · {run.status}
                    </p>
                    <p className="mt-1 text-sand">
                      {fmtDate(run.finishedAt ?? run.startedAt)} · {run.passedCount} passed ·{" "}
                      {run.failedCount} failed · {run.totalCount} total
                    </p>
                    {run.summary && <p className="mt-1 leading-6 text-cream">{run.summary}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </main>
  );
}
