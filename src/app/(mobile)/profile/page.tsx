"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FileText,
  ShieldCheck,
  History,
  Fingerprint,
  Scale,
  Users,
  Crown,
  ChevronRight,
  Plug,
  Check,
  LogOut,
  KeyRound,
  Loader2,
  Monitor,
  Moon,
  Sun,
  Zap,
  X,
  ExternalLink,
  HardDrive,
} from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { FileSheet } from "@/components/ui/FileSheet";
import { Toggle } from "@/components/ui/Toggle";
import { SegmentedControl, type SegmentItem } from "@/components/ui/SegmentedControl";
import { applyGlassPreference, readGlassPreference } from "@/lib/glass";
import {
  applyThemePreference,
  readThemePreference,
  type ThemePreference,
} from "@/lib/theme";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { useSessionUser } from "@/components/layout/AppShell";
import Link from "next/link";
import { generateAgentFiles } from "@/lib/agentFiles";
import { PasskeySettings } from "@/components/passkeys/PasskeySettings";

const FILE_META: Record<string, { icon: typeof FileText; desc: string }> = {
  "IDENTITY.md": { icon: Fingerprint, desc: "Who she is" },
  "SOUL.md": { icon: ShieldCheck, desc: "Persona & voice" },
  "USER.md": { icon: Users, desc: "What she knows about you" },
  "RULES.md": { icon: Scale, desc: "Hard boundaries" },
  "MEMORY.md": { icon: History, desc: "Durable memory" },
};

const FILE_ORDER = ["IDENTITY.md", "SOUL.md", "USER.md", "RULES.md", "MEMORY.md"];

// Appearance theme — System follows the device, Light/Dark force it.
// Same SegmentedControl as the chat Work/Code switch.
const THEME_ITEMS: SegmentItem<ThemePreference>[] = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

export default function ProfilePage() {
  const user = useSessionUser();
  const router = useRouter();

  const [files, setFiles] = useState<Record<string, string>>({});
  const [fileOpen, setFileOpen] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [censorship, setCensorship] = useState(
    (user?.censorship as "open" | "guarded" | "strict") ?? "open",
  );
  const [empowerment, setEmpowerment] = useState(user?.empowerment ?? true);

  // Liquid glass appearance (client-side preference, like the Dash).
  const [liquidGlass, setLiquidGlass] = useState(true);
  useEffect(() => {
    setLiquidGlass(readGlassPreference());
  }, []);

  // Appearance theme (client-side preference, persisted like glass).
  const [theme, setTheme] = useState<ThemePreference>("system");
  useEffect(() => {
    setTheme(readThemePreference());
  }, []);

  // BYOK LLM settings
  const [llm, setLlm] = useState<{
    hasKey: boolean;
    provider: string | null;
    model: string | null;
  } | null>(null);
  const [providers, setProviders] = useState<string[]>([]);
  const [keyOpen, setKeyOpen] = useState(false);
  const [keyProvider, setKeyProvider] = useState("meta");
  const [KeyValue, setKeyValue] = useState("");
  const [keyModel, setKeyModel] = useState("");
  const [keyBaseUrl, setKeyBaseUrl] = useState("");
  const [keySaving, setKeySaving] = useState(false);
  const [keyNote, setKeyNote] = useState<string | null>(null);

  // Upgrade flow
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [billingNote, setBillingNote] = useState<string | null>(null);
  interface BillingSummary {
    plan: string;
    status: string;
    limits: { maxAgents: number | null; maxWorkflows: number; dailyMessages: number };
    usage: { messagesUsed: number; workflows: number };
    billingEnabled: boolean;
    cryptoPaymentsEnabled: boolean;
  }
  const [billing, setBilling] = useState<BillingSummary | null>(null);

  // Connectors
  interface ConnectorRow {
    id: string;
    name: string;
    desc: string;
    keyConnectable: boolean;
    oauthOnly: boolean;
    connected: boolean;
    meta: Record<string, unknown> | null;
    lastSyncAt: string | null;
    lastSyncInfo: string | null;
    keyHint?: string;
    keyUrl?: string;
  }
  const [connectors, setConnectors] = useState<ConnectorRow[]>([]);
  const [connOpen, setConnOpen] = useState(false);
  const [connKind, setConnKind] = useState<string>("github");
  const [connKey, setConnKey] = useState("");
  const [connBusy, setConnBusy] = useState(false);
  const [connError, setConnError] = useState<string | null>(null);

  // Slice 3 — provider + connector health display.
  interface ProviderHealthRow {
    provider: string;
    model: string | null;
    source: "user" | "server" | "none";
    probe: string | null;
    tier?: "free" | null;
  }
  const PROVIDER_DISPLAY: Record<string, string> = {
    meta: "Meta",
    openai: "OpenAI",
    anthropic: "Anthropic",
    groq: "Groq",
    openrouter: "OpenRouter",
    cerebras: "Cerebras",
    mistral: "Mistral",
    gemini: "Gemini",
    ollama: "Ollama",
  };
  const [providerHealth, setProviderHealth] = useState<ProviderHealthRow[]>([]);
  const [tinker, setTinker] = useState<{
    enabled: boolean;
    localModel: boolean;
    provider: string | null;
    model: string | null;
  } | null>(null);
  const [healthChecking, setHealthChecking] = useState(false);
  const [healthCheckedAt, setHealthCheckedAt] = useState<string | null>(null);
  // Per-connector re-verify state (Slice 3): checking / checked-OK / error text.
  const [connChecking, setConnChecking] = useState<Record<string, boolean>>({});
  const [connCheckedOk, setConnCheckedOk] = useState<Record<string, boolean>>({});
  const [connCheckError, setConnCheckError] = useState<Record<string, string>>({});

  function probeChip(probe: string | null) {
    switch (probe) {
      case "ok":
        return <Chip tone="complete">Healthy</Chip>;
      case "billing":
        return <Chip tone="alert">Billing issue</Chip>;
      case "invalid_key":
        return <Chip tone="alert">Key rejected</Chip>;
      case "unavailable":
        return <Chip tone="neutral">Unreachable</Chip>;
      case "unsupported":
        return <Chip tone="neutral">Can&apos;t check</Chip>;
      case "unknown":
        return <Chip tone="neutral">Unknown</Chip>;
      default:
        return null;
    }
  }

  const agentName = user?.agentName || "Oretha";
  const first = (user?.name ?? "friend").split(" ")[0];

  // fallback templates so the sheet is never empty, even pre-generation
  const fallback = useCallback(
    () =>
      generateAgentFiles({
        agentName,
        agentEmoji: user?.agentEmoji ?? "",
        voice: "balanced",
        censorship,
        empowerment,
        responseLength: "balanced",
        timezone: null,
        userFirstName: first,
        userWork: null,
        userInterests: [],
        mailboxApiKey: null,
      }),
    [agentName, user, censorship, empowerment, first],
  );

  useEffect(() => {
    fetch("/api/agent-files")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const map: Record<string, string> = {};
        for (const f of data?.files ?? []) map[f.name] = f.content;
        setFiles(map);
      })
      .catch(() => setFiles({}));
    fetch("/api/user-llm")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.settings) setLlm(d.settings);
        if (d?.providers) setProviders(d.providers);
      })
      .catch(() => {});
    fetch("/api/connectors")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.connectors)) setConnectors(d.connectors);
      })
      .catch(() => {});
    fetch("/api/llm-status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.providers)) setProviderHealth(d.providers);
        if (d?.tinker) setTinker(d.tinker);
      })
      .catch(() => {});
    fetch("/api/billing")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.plan) setBilling(d);
      })
      .catch(() => {});
  }, []);

  async function saveFile(name: string, content: string) {
    setFiles((f) => ({ ...f, [name]: content }));
    await fetch("/api/agent-files", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, content }),
    });
  }

  async function patchSettings(data: Record<string, unknown>) {
    await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    router.refresh();
  }

  async function signOut() {
    setSigningOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/welcome");
    router.refresh();
  }

  async function saveKey() {
    if (keySaving) return;
    setKeySaving(true);
    setKeyNote(null);
    try {
      const r = await fetch("/api/user-llm", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // Only send a key when one was typed — sending "" would wipe
          // the stored key, which is what "Keep saved" must not do.
          ...(KeyValue.trim() ? { apiKey: KeyValue.trim() } : {}),
          provider: keyProvider,
          model: keyModel.trim() || null,
          // Ollama only: the deployed app can't reach localhost:11434,
          // so a hosted URL goes here (blank keeps the local default).
          ...(keyProvider === "ollama"
            ? { baseUrl: keyBaseUrl.trim() || null }
            : {}),
        }),
      });
      const d = await r.json().catch(() => null);
      if (!r.ok) {
        setKeyNote(
          d?.error === "unknown_provider"
            ? "Pick a provider from the list."
            : "That key doesn't look right — check it and try again.",
        );
        return;
      }
      setLlm(d.settings);
      setKeyValue("");
      setKeyOpen(false);
      setKeyNote(
        d.settings?.hasKey
          ? "Key saved — your own model now answers first."
          : "Key removed — back on the community models.",
      );
      setTimeout(() => setKeyNote(null), 5000);
    } finally {
      setKeySaving(false);
    }
  }

  async function connectConnector() {
    if (connBusy) return;
    setConnBusy(true);
    setConnError(null);
    try {
      const r = await fetch("/api/connectors", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: connKind, apiKey: connKey.trim() }),
      });
      const d = await r.json().catch(() => null);
      if (!r.ok) {
        setConnError(
          d?.error === "not_key_connectable"
            ? "This connector doesn't take a key."
            : (d?.error ?? "Validation failed — check the key."),
        );
        return;
      }
      // Connected — sync right away so work lands on the board.
      await fetch("/api/connectors/sync", { method: "POST" }).catch(() => {});
      clearConnVerify(connKind);
      const fresh = await fetch("/api/connectors").then((x) => x.json()).catch(() => null);
      if (Array.isArray(fresh?.connectors)) setConnectors(fresh.connectors);
      setConnOpen(false);
      setKeyNote("Connected — syncing work to the task board.");
      setTimeout(() => setKeyNote(null), 5000);
    } finally {
      setConnBusy(false);
    }
  }

  // Slice 3: live provider health — explicit check, not on every visit
  // (the probe calls each configured provider; probing is explicit
  // everywhere else in the app too). No completions are spent.
  async function checkProviderHealth() {
    if (healthChecking) return;
    setHealthChecking(true);
    try {
      const d = await fetch("/api/llm-status?probe=1")
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      if (Array.isArray(d?.providers)) {
        setProviderHealth(d.providers);
        if (d?.tinker) setTinker(d.tinker);
        setHealthCheckedAt(
          new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
        );
      }
    } finally {
      setHealthChecking(false);
    }
  }

  // Slice 3: re-verify one stored connector key live, server-side.
  async function verifyConnector(kind: string) {
    setConnChecking((v) => ({ ...v, [kind]: true }));
    setConnCheckError((v) => {
      const n = { ...v };
      delete n[kind];
      return n;
    });
    setConnCheckedOk((v) => {
      const n = { ...v };
      delete n[kind];
      return n;
    });
    try {
      const d = await fetch("/api/connectors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind }),
      })
        .then((r) => r.json().catch(() => null))
        .catch(() => null);
      if (d?.ok) {
        setConnCheckedOk((v) => ({ ...v, [kind]: true }));
      } else {
        setConnCheckError((v) => ({
          ...v,
          [kind]: d?.error ?? "Check failed — try again.",
        }));
      }
    } finally {
      setConnChecking((v) => ({ ...v, [kind]: false }));
    }
  }

  function clearConnVerify(kind: string) {
    setConnCheckedOk((v) => {
      const n = { ...v };
      delete n[kind];
      return n;
    });
    setConnCheckError((v) => {
      const n = { ...v };
      delete n[kind];
      return n;
    });
  }

  async function disconnectConnector(kind: string) {
    await fetch(`/api/connectors?kind=${kind}`, { method: "DELETE" });
    clearConnVerify(kind);
    const fresh = await fetch("/api/connectors").then((x) => x.json()).catch(() => null);
    if (Array.isArray(fresh?.connectors)) setConnectors(fresh.connectors);
  }

  async function upgrade(toPlan: "free" | "pro") {
    if (upgrading) return;
    setUpgrading(true);
    setBillingNote(null);
    try {
      // Billing live → Stripe Checkout. Billing off → early-access
      // self-serve switch (server refuses it once billing is on).
      const r = billing?.billingEnabled
        ? await fetch("/api/billing/checkout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ plan: toPlan }),
          })
        : await fetch("/api/plan", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ plan: toPlan }),
          });
      const d = await r.json().catch(() => null);
      if (r.ok && d?.url) {
        window.location.href = d.url;
        return;
      }
      if (r.ok) {
        setUpgradeOpen(false);
        router.refresh();
      } else {
        setBillingNote(d?.message ?? "That didn't go through — try again later.");
      }
    } finally {
      setUpgrading(false);
    }
  }

  async function payWithCrypto() {
    if (upgrading) return;
    setUpgrading(true);
    setBillingNote(null);
    try {
      const r = await fetch("/api/billing/crypto/invoice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "pro" }),
      });
      const d = await r.json().catch(() => null);
      if (r.ok && d?.checkoutUrl) {
        window.location.href = d.checkoutUrl;
        return;
      }
      setBillingNote(d?.message ?? "Crypto checkout isn't open yet.");
    } finally {
      setUpgrading(false);
    }
  }

  async function manageBilling() {
    const r = await fetch("/api/billing/portal", { method: "POST" });
    const d = await r.json().catch(() => null);
    if (r.ok && d?.url) window.location.href = d.url;
    else setBillingNote(d?.message ?? "Billing portal isn't open yet.");
  }

  const plan = billing?.plan ?? user?.plan ?? "free";
  const messagesUsed = billing?.usage.messagesUsed ?? 0;
  const dailyMessages = billing?.limits.dailyMessages ?? 20;
  const usagePct = Math.min(100, Math.round((messagesUsed / Math.max(1, dailyMessages)) * 100));

  return (
    <main className="pad-safe-top flex flex-col gap-5 px-4 pt-2">
      <header className="flex flex-col items-center gap-2.5 pt-2 text-center">
        <span className="relative">
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-gold to-violet font-display text-[30px] font-bold text-canvas">
            {user?.avatarSeed || first.charAt(0).toUpperCase()}
          </span>
          <span className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-canvas bg-elevated">
            <FileText size={13} className="text-sand" />
          </span>
        </span>
        <div>
          <h1 className="font-display text-[24px] font-bold text-cream">
            {user?.name ?? "Guest"}
          </h1>
          <p className="text-[13px] text-sand">
            {user?.email ?? ""}
          </p>
        </div>
      </header>

      <section aria-label="Agent files" className="flex flex-col gap-2.5">
        <h2 className="font-display text-[16px] font-bold text-cream">
          {agentName}&apos;s files
        </h2>
        {FILE_ORDER.map((name) => {
          const meta = FILE_META[name];
          return (
            <button
              key={name}
              onClick={() => setFileOpen(name)}
              className="flex items-center gap-3 rounded-[16px] border border-white/8 bg-elevated p-4 text-left transition active:scale-[0.98]"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-violet/20 text-[#c4b5fd]">
                <meta.icon size={18} />
              </span>
              <span className="flex-1">
                <span className="block font-mono text-[14px] font-semibold text-cream">
                  {name}
                </span>
                <span className="block text-[12px] text-clay">
                  {files[name] ? meta.desc : `${meta.desc} · not set up yet`}
                </span>
              </span>
              <ChevronRight size={18} className="text-clay" />
            </button>
          );
        })}
      </section>

      <section aria-label="Plan">
        <div
          className="relative overflow-hidden rounded-[18px] border border-gold/25 p-4"
          style={{
            background:
              "linear-gradient(135deg, rgba(212,162,78,0.14), rgba(124,58,237,0.14))",
          }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Crown size={20} className="text-gold" />
              <div>
                <p className="font-display text-[16px] font-bold text-cream">
                  {plan === "free" ? "Free plan" : `${plan[0].toUpperCase()}${plan.slice(1)} plan`}
                </p>
                <p className="text-[12px] text-sand">
                  {plan === "free"
                    ? "3 agents · 1 workflow · pooled free models"
                    : "Unlimited agents · 5 workflows · priority models"}
                </p>
              </div>
            </div>
            {plan === "free" ? (
              <Button variant="primary" size="sm" onClick={() => setUpgradeOpen(true)}>
                Upgrade
              </Button>
            ) : (
              <Chip tone="gold">
                <Crown size={11} /> {plan === "team" ? "Team" : "Pro"}
              </Chip>
            )}
          </div>
          <div className="mt-3">
            <div className="flex items-center justify-between text-[12px] text-sand">
              <span>Messages today</span>
              <span>
                {messagesUsed} / {dailyMessages}
              </span>
            </div>
            <div
              className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10"
              role="progressbar"
              aria-valuenow={messagesUsed}
              aria-valuemin={0}
              aria-valuemax={dailyMessages}
              aria-label="Messages used today"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-gold to-violet"
                style={{ width: `${usagePct}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11.5px] leading-snug text-clay">
              {plan === "free"
                ? "Free chat rides pooled community models — on busy days the pool can run out before your cap. Your own key rides first and isn't metered."
                : "Resets daily (UTC). Your own key rides first and isn't metered."}
            </p>
            {plan !== "free" && billing?.billingEnabled ? (
              <button
                onClick={manageBilling}
                className="mt-2 min-h-[44px] text-[13px] font-semibold text-gold"
              >
                Manage billing
              </button>
            ) : null}
            {billingNote ? (
              <p className="mt-1 text-[12px] text-sand">{billingNote}</p>
            ) : null}
          </div>
        </div>
      </section>

      <section
        aria-label="Ownership controls"
        className="glass-card flex flex-col gap-3 rounded-[18px] border border-white/8 bg-elevated p-4"
      >
        <h2 className="font-display text-[16px] font-bold text-cream">
          House rules
        </h2>
        <p className="-mt-2 text-[12.5px] leading-snug text-clay">
          How Oretha looks on this device.
        </p>
        <div className="flex flex-col gap-2">
          <p className="text-[14.5px] font-semibold text-cream">
            Appearance
          </p>
          <SegmentedControl
            items={THEME_ITEMS}
            value={theme}
            onChange={(v) => {
              setTheme(v);
              applyThemePreference(v);
            }}
          />
        </div>
        <div className="h-px bg-white/6" />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[14.5px] font-semibold text-cream">
              Censorship level
            </p>
            <p className="text-[12.5px] leading-snug text-clay">
              {censorship === "open"
                ? "Open mode — straight answers, legal and safety guardrails only."
                : censorship === "guarded"
                  ? "Guarded — flags high-stakes topics."
                  : "Strict — conservative on sensitive topics."}
            </p>
          </div>
          <Toggle
            checked={censorship === "open"}
            onChange={(open) => {
              const next = open ? "open" : "guarded";
              setCensorship(next);
              patchSettings({ censorship: next });
            }}
            label="Censorship level"
          />
        </div>
        <div className="h-px bg-white/6" />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[14.5px] font-semibold text-cream">
              Black empowerment mode
            </p>
            <p className="text-[12.5px] leading-snug text-clay">
              {empowerment
                ? "Full warmth, voice, and gold-forward visuals."
                : "Neutral tone and standard visuals."}
            </p>
          </div>
          <Toggle
            checked={empowerment}
            onChange={(v) => {
              setEmpowerment(v);
              patchSettings({ empowerment: v });
            }}
            label="Black empowerment mode"
          />
        </div>
        <div className="h-px bg-white/6" />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[14.5px] font-semibold text-cream">
              Liquid glass
            </p>
            <p className="text-[12.5px] leading-snug text-clay">
              Frosted panels over the drifting gold &amp; violet field.
            </p>
          </div>
          <Toggle
            checked={liquidGlass}
            onChange={(v) => {
              setLiquidGlass(v);
              applyGlassPreference(v);
            }}
            label="Liquid glass"
          />
        </div>
      </section>

      {tinker?.enabled && (
        <section
          aria-label="Tinker Local"
          className="glass-card flex flex-col gap-3 rounded-[18px] border border-white/8 bg-elevated p-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-gold/15 text-gold">
                <HardDrive size={18} />
              </span>
              <div className="min-w-0">
                <h2 className="font-display text-[16px] font-bold text-cream">
                  Tinker Local <span className="text-gold">beta</span>
                </h2>
                <p className="text-[12.5px] leading-snug text-clay">
                  Your data stays on this computer. Oretha is running here,
                  not in the cloud.
                </p>
              </div>
            </div>
            {(() => {
              const ollama = providerHealth.find((p) => p.provider === "ollama");
              return ollama?.probe === "ok" ? (
                <Chip tone="complete">Model connected</Chip>
              ) : ollama?.probe ? (
                <Chip tone="alert">Model unreachable</Chip>
              ) : (
                <Chip tone="gold">On this computer</Chip>
              );
            })()}
          </div>
          <p className="text-[12.5px] leading-snug text-sand">
            Local model:{" "}
            <span className="font-mono text-cream">
              {tinker.model ?? "not set"}
            </span>
            . Optional connectors or your own cloud API key can still send
            data to those services if you turn them on.
          </p>
          <Button
            variant="ghost"
            size="sm"
            className="min-h-11 self-start"
            onClick={checkProviderHealth}
            disabled={healthChecking}
          >
            {healthChecking ? "Checking…" : "Check local model"}
          </Button>
        </section>
      )}

      <PasskeySettings />

      <section aria-label="Muse Dashboard" className="flex flex-col gap-2.5">
        <h2 className="font-display text-[16px] font-bold text-cream">
          Muse Dashboard
        </h2>
        <Link
          href="/dashboard?setup=1"
          className="flex min-h-11 items-center justify-between gap-3 rounded-[16px] border border-white/8 bg-elevated p-4 transition active:scale-[0.98]"
        >
          <span>
            <span className="block text-[14px] font-semibold text-cream">
              Re-run dashboard setup
            </span>
            <span className="block text-[12px] leading-snug text-sand">
              Seven questions that shape your saved dashboard.
            </span>
          </span>
          <span className="text-[13px] font-bold text-gold">Open</span>
        </Link>
      </section>

      <section aria-label="API keys" className="flex flex-col gap-2.5">
        <h2 className="flex items-center gap-2 font-display text-[16px] font-bold text-cream">
          <KeyRound size={16} className="text-gold" /> Model access
        </h2>
        <button
          onClick={() => setKeyOpen(true)}
          className="flex items-center gap-3 rounded-[16px] border border-white/8 bg-elevated p-4 text-left transition active:scale-[0.98]"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-gold/15 text-gold">
            <Zap size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold text-cream">
              Your own API key
            </span>
            <span className="block text-[12px] leading-snug text-clay">
              {llm?.hasKey
                ? `Active — ${llm.provider ?? "custom"}${llm.model ? ` · ${llm.model}` : ""} · answers first, community models as backup`
                : "Bring your own (Meta, OpenAI, Groq…) — encrypted at rest"}
            </span>
          </span>
          <ChevronRight size={18} className="text-clay" />
        </button>
        {keyNote && (
          <p className="rounded-[12px] border border-gold/30 bg-gold/10 px-3 py-2 text-center text-[11.5px] leading-snug text-gold">
            {keyNote}
          </p>
        )}
        {providerHealth.length > 0 && (
          <div className="flex flex-col gap-2 rounded-[16px] border border-white/8 bg-elevated p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[14px] font-semibold text-cream">Providers</p>
              <Button
                variant="ghost"
                size="sm"
                onClick={checkProviderHealth}
                disabled={healthChecking}
              >
                {healthChecking ? "Checking…" : "Check health"}
              </Button>
            </div>
            <p className="-mt-1 text-[12px] leading-snug text-clay">
              Every model provider, and which key answers for it. Check
              health asks each configured provider if its key still works —
              no completions spent.
              {providerHealth.some((p) => p.tier === "free") &&
                " The free tier is the safety net: basic chat keeps answering on it when the main provider is down, within its daily limits."}
            </p>
            {providerHealth.map((p) => (
              <div
                key={p.provider}
                className="flex items-center gap-3 border-t border-white/6 pt-2.5"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/6 font-display text-[13px] font-bold text-cream">
                  {(PROVIDER_DISPLAY[p.provider] ?? p.provider).charAt(0)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-semibold text-cream">
                    {PROVIDER_DISPLAY[p.provider] ?? p.provider}
                  </p>
                  <p className="truncate font-mono text-[11.5px] text-clay">
                    {p.model ?? "—"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {p.tier === "free" && <Chip tone="complete">Free tier</Chip>}
                  {p.source === "user" ? (
                    <Chip tone="gold">Your key</Chip>
                  ) : p.source === "server" ? (
                    <Chip tone="violet">Server key</Chip>
                  ) : (
                    <Chip tone="neutral">Not set up</Chip>
                  )}
                  {probeChip(p.probe)}
                </div>
              </div>
            ))}
            {healthCheckedAt && (
              <p className="text-[11.5px] leading-snug text-clay">
                Last checked {healthCheckedAt} · Anthropic can&apos;t be
                probed — it has no list endpoint.
              </p>
            )}
          </div>
        )}
      </section>

      <section aria-label="Connectors" className="flex flex-col gap-2.5">
        <h2 className="flex items-center gap-2 font-display text-[16px] font-bold text-cream">
          <Plug size={16} className="text-gold" /> Connectors
        </h2>
        {connectors.map((c) => (
          <div
            key={c.id}
            className="flex items-center gap-3 rounded-[16px] border border-white/8 bg-elevated p-3.5"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/6 font-display text-[14px] font-bold text-cream">
              {c.name.charAt(0)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-semibold text-cream">{c.name}</p>
              <p className="truncate text-[12px] text-clay">
                {c.connected && c.id === "email" && c.meta?.address
                  ? String(c.meta.address)
                  : c.connected && c.meta?.login
                    ? `@${String(c.meta.login)}`
                    : c.connected && c.meta?.name
                      ? String(c.meta.name)
                      : c.desc}
              </p>
              {c.connected && c.lastSyncInfo && c.lastSyncInfo !== "mailroom" && (
                <p className="truncate text-[11px] text-clay/70">
                  Last sync: {c.lastSyncInfo}
                </p>
              )}
              {c.oauthOnly && !c.connected && (
                <p className="text-[11px] leading-snug text-clay/70">
                  Needs an Oretha OAuth app — not available yet
                </p>
              )}
              {connCheckError[c.id] && (
                <p className="text-[11px] leading-snug text-alert">
                  {connCheckError[c.id]}
                </p>
              )}
            </div>
            {c.connected ? (
              c.id === "email" ? (
                <Link
                  href="/office/inbox"
                  className="shrink-0 rounded-full border border-white/10 px-3 py-1.5 text-[12px] font-semibold text-sand"
                >
                  Open
                </Link>
              ) : (
                <div className="flex shrink-0 items-center gap-1.5">
                  {connCheckedOk[c.id] ? (
                    <Chip tone="complete">
                      <Check size={11} /> Checked OK
                    </Chip>
                  ) : connCheckError[c.id] ? (
                    <Chip tone="alert">Check failed</Chip>
                  ) : (
                    <Chip tone="complete">
                      <Check size={11} /> Connected
                    </Chip>
                  )}
                  {c.keyConnectable && (
                    <button
                      onClick={() => verifyConnector(c.id)}
                      disabled={connChecking[c.id]}
                      className="rounded-full border border-white/10 px-2.5 py-1 text-[11.5px] font-semibold text-sand transition hover:text-cream disabled:opacity-50"
                    >
                      {connChecking[c.id] ? "Checking…" : "Check"}
                    </button>
                  )}
                  <button
                    aria-label={`Disconnect ${c.name}`}
                    onClick={() => disconnectConnector(c.id)}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-clay transition hover:text-alert"
                  >
                    <X size={14} />
                  </button>
                </div>
              )
            ) : c.oauthOnly ? (
              <Chip tone="neutral" className="shrink-0">
                Unavailable
              </Chip>
            ) : c.id === "email" ? (
              <Link
                href="/office/inbox"
                className="shrink-0 rounded-full border border-gold/40 bg-gold/10 px-3 py-1.5 text-[12px] font-semibold text-gold"
              >
                Set up
              </Link>
            ) : (
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <Chip tone="neutral">Not connected</Chip>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setConnKind(c.id);
                    setConnKey("");
                    setConnError(null);
                    setConnOpen(true);
                  }}
                >
                  Connect
                </Button>
              </div>
            )}
          </div>
        ))}
      </section>

      <button
        onClick={signOut}
        disabled={signingOut}
        className="flex items-center justify-center gap-2 rounded-[16px] border border-alert/30 bg-alert/10 py-3.5 text-[15px] font-semibold text-alert transition active:scale-[0.98] disabled:opacity-50"
      >
        <LogOut size={17} />
        {signingOut ? "Signing out…" : "Sign out"}
      </button>

      <p className="pb-2 text-center text-[11.5px] text-clay">
        Oretha AI v0.3 · Uncensored by design · Your data stays yours
      </p>

      {/* API key editor */}
      <Sheet open={keyOpen} onClose={() => setKeyOpen(false)} title="Your own API key">
        <div className="flex flex-col gap-3.5 pb-4">
          <p className="text-[12.5px] leading-snug text-sand">
            Your key is encrypted (AES-256-GCM) and used only to answer your
            requests. When set, it answers first; platform models stay as
            backup. Remove it anytime.
          </p>

          <div className="flex flex-col gap-2">
            <label className="text-[12px] font-semibold uppercase tracking-wide text-clay">
              Provider
            </label>
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
              {(providers.length ? providers : ["meta", "openai", "groq"]).map((p) => (
                <button
                  key={p}
                  onClick={() => setKeyProvider(p)}
                  className={`shrink-0 rounded-full border px-3.5 py-2 text-[12.5px] font-semibold transition ${
                    keyProvider === p
                      ? "border-gold bg-gold/15 text-gold"
                      : "border-white/10 bg-elevated text-sand"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-[12px] font-semibold uppercase tracking-wide text-clay">
              API key
            </label>
            <input
              type="password"
              autoComplete="off"
              value={KeyValue}
              onChange={(e) => setKeyValue(e.target.value)}
              placeholder={llm?.hasKey ? "•••••••• (saved — paste to replace)" : "Paste your key"}
              className="w-full rounded-[14px] border border-white/10 bg-canvas p-3.5 font-mono text-[14px] text-cream outline-none placeholder:text-clay"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-[12px] font-semibold uppercase tracking-wide text-clay">
              Model (optional)
            </label>
            <input
              value={keyModel}
              onChange={(e) => setKeyModel(e.target.value)}
              placeholder="Default for the provider"
              className="w-full rounded-[14px] border border-white/10 bg-canvas p-3.5 font-mono text-[13.5px] text-cream outline-none placeholder:text-clay"
            />
          </div>

          {keyProvider === "ollama" && (
            <div className="flex flex-col gap-2">
              <label className="text-[12px] font-semibold uppercase tracking-wide text-clay">
                Base URL (optional)
              </label>
              <input
                value={keyBaseUrl}
                onChange={(e) => setKeyBaseUrl(e.target.value)}
                placeholder="https://your-hosted-ollama.example.com/v1"
                className="w-full rounded-[14px] border border-white/10 bg-canvas p-3.5 font-mono text-[13.5px] text-cream outline-none placeholder:text-clay"
              />
              <p className="text-[12px] leading-snug text-clay">
                On the deployed app the default http://localhost:11434
                isn&apos;t reachable — paste a hosted Ollama URL. Leave
                blank to keep the local default for development.
              </p>
            </div>
          )}

          <div className="flex gap-2">
            <Button
              variant="gradient"
              size="md"
              onClick={saveKey}
              loading={keySaving}
              disabled={keySaving || (!KeyValue.trim() && !llm?.hasKey)}
            >
              {keySaving ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />}
              {KeyValue.trim() ? "Save key" : "Keep saved"}
            </Button>
            {llm?.hasKey && (
              <Button
                variant="ghost"
                size="md"
                onClick={() => {
                  setKeyValue("");
                }}
              >
                Type new key
              </Button>
            )}
            {llm?.hasKey && !KeyValue.trim() && (
              <Button
                variant="ghost"
                size="md"
                onClick={async () => {
                  const r = await fetch("/api/user-llm", {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ apiKey: "", provider: keyProvider }),
                  });
                  const d = await r.json().catch(() => null);
                  if (d?.settings) setLlm(d.settings);
                  setKeyOpen(false);
                  setKeyNote("Key removed — back on the community models.");
                  setTimeout(() => setKeyNote(null), 5000);
                }}
              >
                Remove
              </Button>
            )}
          </div>
        </div>
      </Sheet>

      {/* Connector connect sheet */}
      <Sheet open={connOpen} onClose={() => setConnOpen(false)} title={`Connect ${connectors.find(c => c.id === connKind)?.name ?? ""}`}>
        <div className="flex flex-col gap-3.5 pb-4">
          <p className="text-[12.5px] leading-snug text-sand">
            Paste a {connectors.find(c => c.id === connKind)?.keyHint ?? "API key"}. We
            verify it live, store it encrypted (AES-256-GCM), and pull your
            assigned work onto the task board.
          </p>

          <input
            type="password"
            autoComplete="off"
            value={connKey}
            onChange={(e) => setConnKey(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && connectConnector()}
            placeholder="Paste your key"
            className="w-full rounded-[14px] border border-white/10 bg-canvas p-3.5 font-mono text-[14px] text-cream outline-none placeholder:text-clay"
          />

          {connError && (
            <p className="rounded-[12px] border border-alert/30 bg-alert/10 px-3 py-2 text-[12px] leading-snug text-alert">
              {connError}
            </p>
          )}

          <div className="flex gap-2">
            <Button
              variant="gradient"
              size="md"
              onClick={connectConnector}
              loading={connBusy}
              disabled={connBusy || connKey.trim().length < 8}
            >
              {connBusy ? <Loader2 size={16} className="animate-spin" /> : <Plug size={16} />}
              Verify & connect
            </Button>
            {connectors.find((c) => c.id === connKind)?.keyUrl && (
              <a
                href={connectors.find((c) => c.id === connKind)?.keyUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 rounded-full border border-white/10 px-4 py-2.5 text-[13px] font-semibold text-sand"
              >
                Get key <ExternalLink size={13} />
              </a>
            )}
          </div>
        </div>
      </Sheet>

      {/* Upgrade sheet */}
      <Sheet open={upgradeOpen} onClose={() => setUpgradeOpen(false)} title="Oretha Pro">
        <div className="flex flex-col gap-4 pb-4">
          <div className="flex flex-col gap-2.5 rounded-[16px] border border-gold/25 p-4"
            style={{ background: "linear-gradient(135deg, rgba(212,162,78,0.12), rgba(124,58,237,0.12))" }}
          >
            <p className="font-display text-[15px] font-bold text-cream">
              Everything unlocks:
            </p>
            {["Unlimited agents in your crew", "Up to 5 scheduled workflows", "1,000 messages a day", "Priority models — your key rides first"].map((f) => (
              <p key={f} className="flex items-center gap-2 text-[13.5px] text-sand">
                <Check size={14} className="shrink-0 text-gold" /> {f}
              </p>
            ))}
            <p className="text-[12px] leading-snug text-clay">
              {billing?.billingEnabled
                ? "Checkout is handled by Stripe. Cancel anytime from Manage billing."
                : "Billing is launching soon. Early access: Pro activates right now, no card."}
            </p>
            {billingNote ? (
              <p className="text-[12.5px] text-sand">{billingNote}</p>
            ) : null}
          </div>
          <Button
            variant="gradient"
            size="lg"
            onClick={() => upgrade("pro")}
            loading={upgrading}
          >
            <Crown size={18} />{" "}
            {upgrading
              ? "Working…"
              : billing?.billingEnabled
                ? "Upgrade with card"
                : "Activate Pro"}
          </Button>
          {billing?.cryptoPaymentsEnabled ? (
            <Button
              variant="ghost"
              size="lg"
              onClick={payWithCrypto}
              loading={upgrading}
            >
              Pay with crypto
            </Button>
          ) : null}
          <a
            href="/pricing"
            className="flex min-h-[44px] items-center justify-center text-center text-[13px] font-semibold text-gold"
          >
            Compare plans
          </a>
          <button
            onClick={() => setUpgradeOpen(false)}
            className="text-center text-[13px] font-semibold text-clay"
          >
            Not now
          </button>
        </div>
      </Sheet>

      <FileSheet
        open={fileOpen !== null}
        filename={fileOpen ?? ""}
        content={
          fileOpen
            ? (files[fileOpen] ?? fallback()[fileOpen as keyof ReturnType<typeof generateAgentFiles>] ?? "")
            : ""
        }
        onClose={() => setFileOpen(null)}
        onSave={saveFile}
      />
    </main>
  );
}
