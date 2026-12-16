"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  Loader2,
  Plug,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Chip, type ChipTone } from "@/components/ui/Chip";
import { Sheet } from "@/components/ui/Sheet";
import { ConnectorIcon } from "./ConnectorIcon";
import { McpServersSection } from "./McpServersSection";
import { ORETHA_PROGRAMS } from "@/lib/connectorCatalog";

type ConnectorStatus =
  | "connected"
  | "available"
  | "setup_needed"
  | "coming_soon"
  | "needs_attention"
  | "setup_pending";

interface ConnectorField {
  name: string;
  label: string;
  type: "password" | "text" | "url";
  placeholder: string;
  help?: string;
  required: boolean;
}

interface ConnectorRow {
  id: string;
  name: string;
  category: string;
  desc: string;
  enables: string[];
  permissions: string[];
  authType: "api_key" | "oauth" | "webhook" | "mailbox";
  availability: "available" | "setup_needed" | "coming_soon";
  status: ConnectorStatus;
  connected: boolean;
  brandColor: string;
  keyConnectable: boolean;
  oauthOnly: boolean;
  keyHint?: string;
  keyUrl?: string;
  docsUrl?: string;
  setupSteps: string[];
  fields?: ConnectorField[];
  googleService?: "gmail" | "gcalendar" | "drive" | "youtube";
  scopes?: string[];
  optionalScopes?: { id: string; label: string; scope: string }[];
  meta: Record<string, unknown> | null;
  accountLabel: string | null;
  grantedScopes: string[];
  services: string[];
  lastSyncAt: string | null;
  lastSyncInfo: string | null;
  lastHealthAt: string | null;
  lastHealthInfo: string | null;
  setupNeeded?: boolean;
  setupPending?: boolean;
  helpHref?: string;
  icon?: string;
  usedBy?: { id: string; label: string }[];
}

/* Hero icon row: the marks people look for first. Static so the hero
 * renders before the catalog fetch lands. */
const HERO_ICONS = [
  { id: "gmail", name: "Gmail", brandColor: "#ea4335" },
  { id: "gcalendar", name: "Google Calendar", brandColor: "#4285f4" },
  { id: "github", name: "GitHub", brandColor: "#f5f5f5" },
  { id: "slack", name: "Slack", brandColor: "#e01e5a" },
  { id: "notion", name: "Notion", brandColor: "#f5f5f5" },
  { id: "stripe", name: "Stripe", brandColor: "#635bff" },
  { id: "shopify", name: "Shopify", brandColor: "#95bf47" },
  { id: "youtube", name: "YouTube", brandColor: "#ff0033" },
] as const;

type ConnectionsTab = "connectors" | "mcp" | "programs";

const GOOGLE_SERVICE_ROWS = [
  { id: "gmail", label: "Gmail", detail: "Read mail first; sending is optional.", brandColor: "#ea4335" },
  { id: "gcalendar", label: "Google Calendar", detail: "Read calendars first; event changes are optional.", brandColor: "#4285f4" },
  { id: "drive", label: "Google Drive", detail: "Only files Oretha creates or you open with Oretha.", brandColor: "#34a853" },
  { id: "youtube", label: "YouTube", detail: "Read your channel first; uploads are optional.", brandColor: "#ff0033" },
] as const;


/* Wizard step 1: plain-language goals mapped to catalog categories.
 * "Recommended" ids sort first in step 2; search and "show all"
 * always reach every one of the 38 profiles. */
const WIZARD_GOALS: {
  id: string;
  label: string;
  detail: string;
  categories: string[];
  recommended: string[];
  icon: string;
  iconName: string;
  brandColor: string;
}[] = [
  {
    id: "email-calendar",
    label: "Email, calendar & files",
    detail: "Inbox triage, your schedule, and documents",
    categories: ["Google", "Communication"],
    recommended: ["gmail", "gcalendar", "drive", "google", "email"],
    icon: "gmail",
    iconName: "Gmail",
    brandColor: "#ea4335",
  },
  {
    id: "work",
    label: "Tasks, docs & code",
    detail: "Issues, pull requests, pages, and tables",
    categories: ["Work & code"],
    recommended: ["github", "linear", "notion"],
    icon: "github",
    iconName: "GitHub",
    brandColor: "#f5f5f5",
  },
  {
    id: "talk",
    label: "Messages & calls",
    detail: "Chat, servers, phone numbers, and SMS",
    categories: ["Communication"],
    recommended: ["slack", "discord", "email", "telnyx"],
    icon: "slack",
    iconName: "Slack",
    brandColor: "#e01e5a",
  },
  {
    id: "sell",
    label: "Sell & get paid",
    detail: "Store, payments, customers, and deals",
    categories: ["Commerce", "CRM & sales", "Finance"],
    recommended: ["shopify", "stripe", "hubspot"],
    icon: "shopify",
    iconName: "Shopify",
    brandColor: "#95bf47",
  },
  {
    id: "money",
    label: "Money & books",
    detail: "Payments, invoices, and accounting",
    categories: ["Finance"],
    recommended: ["stripe", "quickbooks"],
    icon: "stripe",
    iconName: "Stripe",
    brandColor: "#635bff",
  },
  {
    id: "audience",
    label: "Grow my audience",
    detail: "Video and social accounts",
    categories: ["Social & video", "Google"],
    recommended: ["youtube", "x", "instagram", "tiktok"],
    icon: "youtube",
    iconName: "YouTube",
    brandColor: "#ff0033",
  },
  {
    id: "meetings",
    label: "Meetings & bookings",
    detail: "Calls, recordings, and scheduling links",
    categories: ["Meetings & scheduling", "Google"],
    recommended: ["calendly", "zoom", "gcalendar"],
    icon: "calendly",
    iconName: "Calendly",
    brandColor: "#006bff",
  },
  {
    id: "automate",
    label: "Automate busywork",
    detail: "Send events between Oretha and other tools",
    categories: ["Automation"],
    recommended: ["zapier", "make", "webhook", "n8n"],
    icon: "zapier",
    iconName: "Zapier",
    brandColor: "#ff4f00",
  },
  {
    id: "build",
    label: "Websites, data & AI models",
    detail: "Deploys, databases, and your own model keys",
    categories: ["Data & infrastructure", "AI models", "Work & code"],
    recommended: ["vercel", "groq", "openai", "anthropic"],
    icon: "vercel",
    iconName: "Vercel",
    brandColor: "#f5f5f5",
  },
  {
    id: "everything",
    label: "Show me everything",
    detail: "All connectors, no filtering",
    categories: [],
    recommended: [],
    icon: "rest-api",
    iconName: "REST API",
    brandColor: "#7c5cff",
  },
];

const WIZARD_STEP_LABELS = [
  "What do you want to do?",
  "Pick a connector",
  "Check the permission",
  "Connect it",
  "Test & done",
];

function statusLabel(status: ConnectorStatus): string {
  switch (status) {
    case "connected":
      return "Connected";
    case "available":
      return "Available";
    case "setup_needed":
      return "Setup needed";
    case "coming_soon":
      return "Coming soon";
    case "needs_attention":
      return "Needs attention";
    case "setup_pending":
      return "Setup finishing";
  }
}

function statusTone(status: ConnectorStatus): ChipTone {
  switch (status) {
    case "connected":
      return "complete";
    case "available":
      return "gold";
    case "setup_needed":
      return "violet";
    case "needs_attention":
      return "alert";
    case "setup_pending":
      return "violet";
    default:
      return "neutral";
  }
}

function authLabel(row: ConnectorRow): string {
  switch (row.authType) {
    case "oauth":
      return "Sign-in approval";
    case "webhook":
      return "Webhook";
    case "mailbox":
      return "Mailbox setup";
    default:
      return "API key";
  }
}

export function ConnectorsSection() {
  const [connectors, setConnectors] = useState<ConnectorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<ConnectionsTab>("connectors");
  const [banner, setBanner] = useState<string | null>(null);

  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formNote, setFormNote] = useState<string | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [webhookSecret, setWebhookSecret] = useState<{
    url: string;
    secret: string;
    header: string;
  } | null>(null);
  const [googleServices, setGoogleServices] = useState<string[]>([]);
  const [googleOptions, setGoogleOptions] = useState<string[]>([]);
  const [setupPending, setSetupPending] = useState(false);
  const [setupMessage, setSetupMessage] = useState<string | null>(null);

  /* Connector wizard (primary flow). Reuses the same selected-row
   * state and connect/health handlers as the catalog detail sheet. */
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);
  const [wizardGoalId, setWizardGoalId] = useState<string | null>(null);
  const [wizardQuery, setWizardQuery] = useState("");
  const [wizardShowAll, setWizardShowAll] = useState(false);
  const [wizardDoneNote, setWizardDoneNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await fetch("/api/connectors")
      .then(async (res) => {
        if (!res.ok) throw new Error("load_failed");
        return res.json();
      })
      .catch(() => null);
    if (Array.isArray(data?.connectors)) {
      setConnectors(data.connectors);
      setSetupPending(Boolean(data.setupPending));
      setSetupMessage(
        typeof data.message === "string" ? data.message : null,
      );
      setLoadError(null);
    } else {
      setLoadError("Connectors could not load — pull to refresh or try again.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("connector") !== "google") return;
    const connected = params.get("connected");
    const error = params.get("error");
    if (connected) {
      setBanner(`Google connected: ${connected.split(",").join(", ")}.`);
      setSelectedId("google");
      setWizardDoneNote(
        `Google connected: ${connected.split(",").join(", ")}.`,
      );
      setWizardStep(5);
      setWizardOpen(true);
    } else if (error === "setup_needed") {
      setBanner("Google setup is not finished on the server yet. Open Google for the owner steps.");
      setSelectedId("google");
    } else if (error === "cancelled") {
      setBanner("Google sign-in was cancelled. Nothing was connected.");
    } else if (error === "choose_service") {
      setBanner("Choose at least one Google service, then try again.");
      setSelectedId("google");
    } else if (error) {
      setBanner("Google could not connect. Check the setup and try again.");
      setSelectedId("google");
    }
    params.delete("connector");
    params.delete("connected");
    params.delete("error");
    const next = `${window.location.pathname}${params.toString() ? `?${params}` : ""}`;
    window.history.replaceState(null, "", next);
  }, []);

  const selected = connectors.find((row) => row.id === selectedId) ?? null;
  const googleRow = connectors.find((row) => row.id === "google") ?? null;

  useEffect(() => {
    if (!selected) return;
    setFieldValues({});
    setFormError(null);
    setFormNote(null);
    setConfirmDisconnect(false);
    setWebhookSecret(null);
    if (selected.id === "google" || selected.googleService) {
      const already = googleRow?.services ?? [];
      const initial = selected.googleService
        ? [...new Set([...already, selected.googleService])]
        : already.length
          ? already
          : ["gmail", "gcalendar", "drive", "youtube"];
      setGoogleServices(initial);
      const granted = new Set(googleRow?.grantedScopes ?? []);
      const options = connectors
        .flatMap((row) => row.optionalScopes ?? [])
        .filter((option) => granted.has(option.scope))
        .map((option) => option.id);
      setGoogleOptions([...new Set(options)]);
    }
    // Reset the setup form only when a different connector opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const categories = useMemo(
    () => ["All", ...new Set(connectors.map((row) => row.category))],
    [connectors],
  );
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return connectors.filter((row) => {
      if (category !== "All" && row.category !== category) return false;
      if (!needle) return true;
      return [row.name, row.category, row.desc, ...row.enables]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [category, connectors, query]);
  const grouped = useMemo(() => {
    const map = new Map<string, ConnectorRow[]>();
    for (const row of visible) {
      const list = map.get(row.category) ?? [];
      list.push(row);
      map.set(row.category, list);
    }
    return [...map.entries()];
  }, [visible]);

  const connectedCount = connectors.filter((row) => row.connected).length;

  async function submitKeyForm(): Promise<boolean> {
    if (!selected || busy) return false;
    setBusy(true);
    setFormError(null);
    setFormNote(null);
    try {
      const res = await fetch("/api/connectors", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: selected.id, fields: fieldValues }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setFormError(data?.error ?? "That did not verify — check the details and try again.");
        return false;
      }
      if (selected.id === "github" || selected.id === "linear") {
        await fetch("/api/connectors/sync", { method: "POST" }).catch(() => {});
      }
      await load();
      setFieldValues({});
      setFormNote(
        selected.id === "github" || selected.id === "linear"
          ? "Connected and verified. Assigned work is syncing to the task board."
          : "Connected and verified live.",
      );
      if (wizardOpen) setWizardStep(5);
      return true;
    } catch {
      setFormError("Connection check failed — check your internet and try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function createWebhook(): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    setFormError(null);
    setFormNote(null);
    try {
      const res = await fetch("/api/connectors", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "webhook" }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.webhook) {
        setFormError(data?.error ?? "Webhook could not be created — try again.");
        return false;
      }
      setWebhookSecret(data.webhook);
      await load();
      setFormNote("Webhook created. Copy the secret now — it is shown once.");
      if (wizardOpen) setWizardStep(5);
      return true;
    } catch {
      setFormError("Webhook could not be created — try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function checkHealth() {
    if (!selected || busy) return;
    setBusy(true);
    setFormError(null);
    setFormNote(null);
    try {
      const res = await fetch("/api/connectors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: selected.id }),
      });
      const data = await res.json().catch(() => null);
      await load();
      if (data?.ok) {
        setFormNote(
          selected.id === "webhook"
            ? "Test ping received — the webhook is working."
            : "Checked live — this connection is working.",
        );
      } else {
        setFormError(data?.error ?? "Check failed — reconnect this service.");
      }
    } catch {
      setFormError("Check failed — try again.");
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    if (!selected || busy) return;
    setBusy(true);
    setFormError(null);
    try {
      const res = await fetch(
        `/api/connectors?kind=${encodeURIComponent(selected.id)}`,
        { method: "DELETE" },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setFormError("Disconnect failed — try again.");
        return;
      }
      await load();
      setConfirmDisconnect(false);
      setWebhookSecret(null);
      setFormNote(
        selected.id === "google" || selected.googleService
          ? data.revoked
            ? "Google disconnected and access revoked at Google."
            : "Google disconnected here. Google did not confirm revocation — remove Oretha in your Google Account permissions too."
          : `${selected.name} disconnected. Oretha deleted the stored credential.`,
      );
    } catch {
      setFormError("Disconnect failed — try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copyText(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setFormNote(`${label} copied.`);
    } catch {
      setFormError(`Copy failed — select the ${label.toLowerCase()} and copy it manually.`);
    }
  }

  function googleStartHref() {
    const params = new URLSearchParams({
      services: googleServices.join(","),
    });
    if (googleOptions.length) params.set("options", googleOptions.join(","));
    return `/api/connectors/google/start?${params.toString()}`;
  }

  const googleOptionalRows = connectors.flatMap((row) =>
    (row.optionalScopes ?? []).map((option) => ({
      ...option,
      service: row.googleService,
      serviceName: row.name,
    })),
  );



  const wizardGoal =
    WIZARD_GOALS.find((goal) => goal.id === wizardGoalId) ?? null;
  const wizardRows = useMemo(() => {
    const needle = wizardQuery.trim().toLowerCase();
    if (needle) {
      // Search always covers every profile, whatever the goal was.
      return connectors.filter((row) =>
        [row.name, row.category, row.desc, ...row.enables]
          .join(" ")
          .toLowerCase()
          .includes(needle),
      );
    }
    if (!wizardGoal || wizardShowAll || wizardGoal.categories.length === 0) {
      return connectors;
    }
    const recommended = new Set(wizardGoal.recommended);
    const inGoal = connectors.filter(
      (row) =>
        wizardGoal.categories.includes(row.category) ||
        recommended.has(row.id),
    );
    return [
      ...inGoal.filter((row) => recommended.has(row.id)),
      ...inGoal.filter((row) => !recommended.has(row.id)),
    ];
  }, [connectors, wizardGoal, wizardQuery, wizardShowAll]);

  function openWizard(goalId?: string) {
    setWizardQuery("");
    setWizardDoneNote(null);
    setFormError(null);
    setFormNote(null);
    setSelectedId(null);
    if (goalId) {
      /* Hero goal tile: land straight on the connector picks. */
      setWizardGoalId(goalId);
      setWizardShowAll(goalId === "everything");
      setWizardStep(2);
    } else {
      setWizardStep(1);
      setWizardGoalId(null);
      setWizardShowAll(false);
    }
    setWizardOpen(true);
  }

  function closeWizard() {
    setWizardOpen(false);
    setSelectedId(null);
    setWizardDoneNote(null);
  }

  function pickWizardGoal(goalId: string) {
    setWizardGoalId(goalId);
    setWizardQuery("");
    setWizardShowAll(goalId === "everything");
    setWizardStep(2);
  }

  function pickWizardConnector(id: string) {
    setSelectedId(id);
    setWizardDoneNote(null);
    setWizardStep(3);
  }

  /* The actual connect controls — Google sign-in picker, API-key form
   * with live validation, webhook creation, mailroom link — shared
   * verbatim by the catalog detail sheet and wizard step 4, so both
   * flows validate, store, and report identically. */
  function renderConnectControls() {
    if (!selected) return null;
    if (setupPending && selected.id !== "email") {
      return (
        <div className="mt-4 rounded-[16px] border border-violet/30 bg-violet/10 p-4">
          <p className="text-[13.5px] font-semibold text-cream">
            Setup is still finishing
          </p>
          <p className="mt-1 text-[12.5px] leading-snug text-sand">
            {setupMessage ??
              "Connecting opens again in a minute — try again shortly. Nothing you saved is lost."}
          </p>
        </div>
      );
    }
    return (
      <>
            {(selected.id === "google" || selected.googleService) && (
              <div className="mt-4 rounded-[16px] border border-gold/25 bg-gold/8 p-4">
                <h3 className="font-display text-[15px] font-bold text-cream">
                  One Google permission
                </h3>
                <p className="mt-1.5 text-[12.5px] leading-snug text-sand">
                  YouTube uses the same Google sign-in as Gmail, Calendar, and
                  Drive. Choose only the services you want now; Oretha can ask
                  Google for one more permission later without starting over.
                </p>
                <div className="mt-3 flex flex-col gap-2">
                  {GOOGLE_SERVICE_ROWS.map((service) => {
                    const checked = googleServices.includes(service.id);
                    const already = googleRow?.services.includes(service.id);
                    return (
                      <label
                        key={service.id}
                        className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[12px] border border-white/8 bg-canvas/60 px-3 py-2.5"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(event) =>
                            setGoogleServices((current) =>
                              event.target.checked
                                ? [...new Set([...current, service.id])]
                                : current.filter((id) => id !== service.id),
                            )
                          }
                          className="h-5 w-5 shrink-0 accent-[#d4a017]"
                        />
                        <ConnectorIcon
                          id={service.id}
                          name={service.label}
                          brandColor={service.brandColor}
                          size={36}
                        />
                        <span className="flex-1">
                          <span className="block text-[13.5px] font-semibold text-cream">
                            {service.label}
                            {already ? " · already allowed" : ""}
                          </span>
                          <span className="block text-[12px] leading-snug text-sand">
                            {service.detail}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
                <div className="mt-3 flex flex-col gap-2">
                  {googleOptionalRows
                    .filter((option) => option.service && googleServices.includes(option.service))
                    .map((option) => (
                      <label
                        key={option.id}
                        className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[12px] border border-white/8 px-3 py-2.5"
                      >
                        <input
                          type="checkbox"
                          checked={googleOptions.includes(option.id)}
                          onChange={(event) =>
                            setGoogleOptions((current) =>
                              event.target.checked
                                ? [...new Set([...current, option.id])]
                                : current.filter((id) => id !== option.id),
                            )
                          }
                          className="h-5 w-5 shrink-0 accent-[#7c5cff]"
                        />
                        <span className="text-[12.5px] leading-snug text-sand">
                          <strong className="text-cream">Optional:</strong> {option.label}
                        </span>
                      </label>
                    ))}
                </div>
                {googleRow?.connected && (
                  <p className="mt-3 text-[12px] leading-snug text-sand">
                    Unchecking a service here does not remove permission Google
                    already granted. To remove access, disconnect Google below,
                    then reconnect with only the services you want.
                  </p>
                )}
                {selected.setupNeeded ? (
                  <div className="mt-3 rounded-[12px] border border-violet/30 bg-violet/10 p-3">
                    <p className="text-[13px] font-semibold text-cream">
                      Owner setup needed before sign-in can open
                    </p>
                    <ol className="mt-2 list-decimal space-y-1 pl-5 text-[12.5px] leading-snug text-sand">
                      {selected.setupSteps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </div>
                ) : (
                  <a
                    href={googleServices.length ? googleStartHref() : undefined}
                    aria-disabled={googleServices.length === 0}
                    className={`mt-4 flex min-h-11 items-center justify-center rounded-[14px] bg-gradient-to-r from-gold to-violet px-5 font-display text-[15px] font-semibold text-canvas transition ${
                      googleServices.length === 0 ? "pointer-events-none opacity-40" : "hover:opacity-90"
                    }`}
                  >
                    {googleRow?.connected ? "Add Google permission" : "Continue with Google"}
                  </a>
                )}
              </div>
            )}

            {selected.id !== "google" && !selected.googleService && (
              <div className="mt-4 rounded-[16px] border border-white/8 bg-elevated p-4">
                <h3 className="font-display text-[15px] font-bold text-cream">
                  Guided setup
                </h3>
                <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-[12.5px] leading-snug text-sand">
                  {selected.setupSteps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>

                {selected.status === "coming_soon" && (
                  <p className="mt-3 rounded-[12px] border border-white/10 bg-canvas/60 p-3 text-[12.5px] leading-snug text-sand">
                    This profile is ready, but Oretha cannot connect it yet.
                    It will stay Coming soon until the provider app and review
                    are finished — no fake Connected state.
                  </p>
                )}

                {selected.id === "email" && (
                  <Link
                    href="/office/inbox"
                    className="mt-4 flex min-h-11 items-center justify-center rounded-[14px] bg-gradient-to-r from-gold to-violet px-5 font-display text-[15px] font-semibold text-canvas"
                  >
                    {selected.connected ? "Open mailroom" : "Set up AgentMail"}
                  </Link>
                )}

                {selected.id === "webhook" && (
                  <div className="mt-4 flex flex-col gap-3">
                    {webhookSecret ? (
                      <>
                        <div>
                          <p className="text-[12px] font-semibold text-cream">Webhook URL</p>
                          <div className="mt-1 flex gap-2">
                            <code className="min-w-0 flex-1 break-all rounded-[12px] border border-white/10 bg-canvas p-3 text-[12px] text-sand">
                              {webhookSecret.url}
                            </code>
                            <button
                              type="button"
                              onClick={() => void copyText(webhookSecret.url, "Webhook URL")}
                              aria-label="Copy webhook URL"
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border border-white/10 text-sand hover:text-cream"
                            >
                              <Copy size={16} />
                            </button>
                          </div>
                        </div>
                        <div>
                          <p className="text-[12px] font-semibold text-cream">
                            Secret header: {webhookSecret.header}
                          </p>
                          <div className="mt-1 flex gap-2">
                            <code className="min-w-0 flex-1 break-all rounded-[12px] border border-gold/30 bg-gold/8 p-3 text-[12px] text-cream">
                              {webhookSecret.secret}
                            </code>
                            <button
                              type="button"
                              onClick={() => void copyText(webhookSecret.secret, "Webhook secret")}
                              aria-label="Copy webhook secret"
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border border-white/10 text-sand hover:text-cream"
                            >
                              <Copy size={16} />
                            </button>
                          </div>
                          <p className="mt-1.5 text-[12px] text-sand">
                            Send JSON with that header. The secret is stored
                            encrypted and will not be shown again.
                          </p>
                        </div>
                      </>
                    ) : (
                      <Button
                        variant="gradient"
                        size="md"
                        onClick={() => void createWebhook()}
                        loading={busy}
                        className="min-h-11"
                      >
                        {selected.connected ? "Create new secret" : "Create webhook"}
                      </Button>
                    )}
                  </div>
                )}

                {selected.id !== "webhook" &&
                  selected.keyConnectable &&
                  selected.availability === "available" && (
                  <form
                    className="mt-4 flex flex-col gap-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void submitKeyForm();
                    }}
                  >
                    {(selected.fields ?? []).map((field) => (
                      <label key={field.name} className="flex flex-col gap-1.5">
                        <span className="text-[12.5px] font-semibold text-cream">
                          {field.label}
                          {field.required ? "" : " (optional)"}
                        </span>
                        <input
                          type={field.type}
                          autoComplete="off"
                          value={fieldValues[field.name] ?? ""}
                          onChange={(event) =>
                            setFieldValues((current) => ({
                              ...current,
                              [field.name]: event.target.value,
                            }))
                          }
                          placeholder={field.placeholder}
                          className="min-h-11 w-full rounded-[14px] border border-white/10 bg-canvas px-3.5 py-3 font-mono text-[13.5px] text-cream outline-none placeholder:text-clay focus:border-gold/60"
                        />
                        {field.help && (
                          <span className="text-[12px] leading-snug text-sand">{field.help}</span>
                        )}
                      </label>
                    ))}
                    <p className="text-[12px] leading-snug text-sand">
                      Oretha checks these details with {selected.name} before
                      saving Connected. Secrets are encrypted at rest and
                      never shown again.
                    </p>
                    <Button
                      type="submit"
                      variant="gradient"
                      size="md"
                      loading={busy}
                      disabled={
                        busy ||
                        (selected.fields ?? []).some(
                          (field) => field.required && !fieldValues[field.name]?.trim(),
                        )
                      }
                      className="min-h-11"
                    >
                      {selected.connected ? "Replace and verify" : "Verify & connect"}
                    </Button>
                  </form>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  {selected.keyUrl && (
                    <a
                      href={selected.keyUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/10 px-4 text-[13px] font-semibold text-sand hover:text-cream"
                    >
                      Get credentials <ExternalLink size={13} />
                    </a>
                  )}
                  {selected.docsUrl && selected.docsUrl !== selected.keyUrl && (
                    <a
                      href={selected.docsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/10 px-4 text-[13px] font-semibold text-sand hover:text-cream"
                    >
                      Provider guide <ExternalLink size={13} />
                    </a>
                  )}
                </div>
              </div>
            )}

      </>
    );
  }

  return (
    <section
      id="connections"
      aria-label="Connections"
      className="flex scroll-mt-24 flex-col gap-3"
    >
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-[18px] font-bold text-cream">
            <Plug size={18} className="text-gold" aria-hidden /> Connections
          </h2>
          <p className="mt-1 text-[12.5px] leading-snug text-sand">
            {loading
              ? "Loading your connections…"
              : `Connectors, MCP servers, and the programs they feed — all in one area. ${connectedCount} connected · ${connectors.length} connector profiles.`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          aria-label="Refresh connections"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/10 bg-elevated text-sand transition hover:text-cream"
        >
          <RefreshCw size={16} />
        </button>
      </div>

      {/* Wizard hero: the guided flow leads the surface, with the brand
          marks and goal tiles visible before any scrolling. */}
      <div className="rounded-[20px] border border-gold/25 bg-elevated p-4 shadow-[inset_0_1px_0_rgba(255,255,255,.06)]">
        <div
          className="flex flex-wrap items-center gap-2"
          aria-label="Popular connectors"
        >
          {HERO_ICONS.map((icon) => (
            <ConnectorIcon
              key={icon.id}
              id={icon.id}
              name={icon.name}
              brandColor={icon.brandColor}
              size={44}
            />
          ))}
          <span className="text-[12px] font-semibold text-sand">
            + {Math.max(connectors.length - HERO_ICONS.length, 30)} more
          </span>
        </div>
        <h3 className="mt-3.5 font-display text-[17px] font-bold text-cream">
          Connect something
        </h3>
        <p className="mt-1 text-[13px] leading-snug text-sand">
          {!loading && connectedCount === 0
            ? "Nothing connected yet — pick a goal below and Oretha walks you through it, step by step. One at a time is fine."
            : "Pick a goal and Oretha walks you through connecting it, step by step — or browse the full catalog below."}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2 min-[600px]:grid-cols-3 min-[1024px]:grid-cols-5">
          {WIZARD_GOALS.map((goal) => (
            <button
              key={goal.id}
              type="button"
              disabled={loading}
              onClick={() => openWizard(goal.id)}
              className="flex min-h-11 items-center gap-2.5 rounded-[14px] border border-white/10 bg-canvas/60 p-2.5 text-left transition hover:border-gold/40 active:scale-[0.99] disabled:opacity-50"
            >
              <ConnectorIcon
                id={goal.icon}
                name={goal.iconName}
                brandColor={goal.brandColor}
                size={36}
              />
              <span className="min-w-0 font-display text-[12.5px] font-bold leading-tight text-cream">
                {goal.label}
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => openWizard()}
          disabled={loading}
          className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-gradient-to-r from-gold to-violet px-5 py-3 font-display text-[15px] font-bold text-canvas transition hover:opacity-90 active:scale-[0.99] disabled:opacity-50"
        >
          <Plug size={17} aria-hidden /> Start the guided wizard
        </button>
      </div>

      {/* One-area hub tabs */}
      <div
        role="tablist"
        aria-label="Connections areas"
        className="grid grid-cols-3 gap-1 rounded-[16px] border border-white/10 bg-elevated p-1"
      >
        {(
          [
            { id: "connectors", label: "Connectors" },
            { id: "mcp", label: "MCP servers" },
            { id: "programs", label: "Programs" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`min-h-11 rounded-[12px] px-2 font-display text-[13.5px] font-bold transition ${
              tab === item.id
                ? "bg-gold/15 text-gold"
                : "text-sand hover:text-cream"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {banner && (
        <p className="rounded-[14px] border border-gold/30 bg-gold/10 px-3.5 py-3 text-[13px] leading-snug text-cream">
          {banner}
        </p>
      )}
      {loadError && (
        <p className="rounded-[14px] border border-alert/30 bg-alert/10 px-3.5 py-3 text-[13px] text-alert">
          {loadError}
        </p>
      )}

      {setupPending && (
        <p className="rounded-[14px] border border-violet/30 bg-violet/10 px-3.5 py-3 text-[13px] leading-snug text-cream">
          {setupMessage ??
            "Setup is still finishing — connectors open again in a minute. You can still browse everything below."}
        </p>
      )}

      {tab === "connectors" && (
        <>
      <h3 className="pt-2 font-display text-[14px] font-bold text-cream">
        Browse all connectors
      </h3>

      <label className="flex min-h-11 items-center gap-2 rounded-[14px] border border-white/10 bg-elevated px-3.5">
        <Search size={16} className="shrink-0 text-sand" />
        <span className="sr-only">Search connectors</span>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search Gmail, Shopify, webhooks…"
          className="min-w-0 flex-1 bg-transparent py-3 text-[14px] text-cream outline-none placeholder:text-clay"
        />
      </label>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {categories.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setCategory(item)}
            aria-pressed={category === item}
            className={`min-h-11 shrink-0 rounded-full border px-4 text-[13px] font-semibold transition ${
              category === item
                ? "border-gold/60 bg-gold/15 text-gold"
                : "border-white/10 bg-elevated text-sand hover:text-cream"
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex min-h-32 items-center justify-center rounded-[18px] border border-white/8 bg-elevated text-sand">
          <Loader2 size={18} className="mr-2 animate-spin" /> Loading…
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-[18px] border border-white/8 bg-elevated p-4">
          <p className="text-[13px] leading-snug text-sand">
            No connectors match that search. Not sure what you need? The
            guided wizard starts from your goal instead of a name.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openWizard()}
              className="flex min-h-11 items-center gap-1.5 rounded-full bg-gradient-to-r from-gold to-violet px-4 font-display text-[13px] font-bold text-canvas transition hover:opacity-90"
            >
              <Plug size={15} aria-hidden /> Open the wizard
            </button>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setCategory("All");
              }}
              className="flex min-h-11 items-center rounded-full border border-white/10 px-4 text-[13px] font-semibold text-sand transition hover:text-cream"
            >
              Clear search
            </button>
          </div>
        </div>
      ) : (
        grouped.map(([group, rows]) => (
          <div key={group} className="flex flex-col gap-2.5">
            <h3 className="pt-1 text-[12px] font-bold uppercase tracking-[0.12em] text-sand">
              {group}
            </h3>
            <div className="grid grid-cols-1 gap-2.5 min-[600px]:grid-cols-2 min-[1024px]:grid-cols-3">
              {rows.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => setSelectedId(row.id)}
                  className="flex min-h-[104px] items-start gap-3 rounded-[18px] border border-white/8 bg-elevated p-3.5 text-left shadow-[inset_0_1px_0_rgba(255,255,255,.05)] transition hover:border-white/15 active:scale-[0.99]"
                >
                  <ConnectorIcon id={row.id} name={row.name} brandColor={row.brandColor} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2">
                      <span className="font-display text-[14.5px] font-bold leading-tight text-cream">
                        {row.name}
                      </span>
                      <ChevronRight size={16} className="mt-0.5 shrink-0 text-sand" />
                    </span>
                    <span className="mt-1 line-clamp-2 block text-[12px] leading-snug text-sand">
                      {row.connected && row.accountLabel
                        ? row.accountLabel
                        : row.desc}
                    </span>
                    <span className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Chip tone={statusTone(row.status)}>
                        {row.status === "connected" && <Check size={11} />}
                        {statusLabel(row.status)}
                      </Chip>
                      <span className="text-[11px] font-medium text-sand">
                        {authLabel(row)}
                      </span>
                    </span>
                    {row.usedBy && row.usedBy.length > 0 && (
                      <span className="mt-1.5 block text-[11px] font-medium text-clay">
                        Used by {row.usedBy.map((program) => program.label).join(" · ")}
                      </span>
                    )}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))
      )}
        </>
      )}

      {tab === "mcp" && <McpServersSection />}

      {tab === "programs" && (
        <div className="flex flex-col gap-3">
          <p className="text-[13px] leading-snug text-sand">
            Which part of Oretha each connection feeds. Some feed a program
            today — GitHub and Linear land on the task board, AgentMail runs
            the mailroom, model keys answer in chat. The rest are verified
            and ready for workflows and briefings as those roll out. Tap any
            connector to open its setup.
          </p>
          {loading ? (
            <div className="flex min-h-32 items-center justify-center rounded-[18px] border border-white/8 bg-elevated text-sand">
              <Loader2 size={18} className="mr-2 animate-spin" aria-hidden /> Loading…
            </div>
          ) : (
            ORETHA_PROGRAMS.map((program) => {
              const rows = connectors.filter((row) =>
                row.usedBy?.some((used) => used.id === program.id),
              );
              if (rows.length === 0) return null;
              const live = rows.filter((row) => row.connected).length;
              return (
                <div
                  key={program.id}
                  className="rounded-[18px] border border-white/8 bg-elevated p-4"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-display text-[15px] font-bold text-cream">
                      {program.label}
                    </h3>
                    <span className="text-[12px] font-semibold text-sand">
                      {live} of {rows.length} connected
                    </span>
                  </div>
                  <p className="mt-0.5 text-[12.5px] leading-snug text-sand">
                    {program.detail}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {rows.map((row) => (
                      <button
                        key={row.id}
                        type="button"
                        onClick={() => {
                          setTab("connectors");
                          setSelectedId(row.id);
                        }}
                        className="flex min-h-11 items-center gap-2 rounded-full border border-white/10 bg-canvas/60 py-1 pl-1 pr-3.5 text-left transition hover:border-gold/40 active:scale-[0.99]"
                      >
                        <ConnectorIcon
                          id={row.icon ?? row.id}
                          name={row.name}
                          brandColor={row.brandColor}
                          size={36}
                        />
                        <span className="font-display text-[13px] font-bold text-cream">
                          {row.name}
                        </span>
                        <Chip tone={statusTone(row.status)}>
                          {statusLabel(row.status)}
                        </Chip>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      <Sheet
        open={selected !== null && !wizardOpen}
        onClose={() => setSelectedId(null)}
        title={selected?.name ?? "Connector"}
        maxWidth="42rem"
      >
        {selected && (
          <div className="max-h-[78dvh] overflow-y-auto pb-5 pr-1">
            <div className="flex items-start gap-3.5">
              <ConnectorIcon
                id={selected.id}
                name={selected.name}
                brandColor={selected.brandColor}
                size={64}
              />
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] leading-snug text-sand">{selected.desc}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Chip tone={statusTone(selected.status)}>
                    {selected.status === "connected" && <Check size={11} />}
                    {statusLabel(selected.status)}
                  </Chip>
                  <Chip tone="outline">{selected.category}</Chip>
                  <Chip tone="outline">{authLabel(selected)}</Chip>
                </div>
                {selected.usedBy && selected.usedBy.length > 0 && (
                  <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-sand">
                    Used by
                    {selected.usedBy.map((program) => (
                      <Chip key={program.id} tone="violet">
                        {program.label}
                      </Chip>
                    ))}
                  </p>
                )}
                {selected.connected && selected.accountLabel && (
                  <p className="mt-2 break-all text-[12.5px] font-semibold text-cream">
                    {selected.accountLabel}
                  </p>
                )}
                {selected.lastHealthInfo && (
                  <p className="mt-1 text-[12px] leading-snug text-sand">
                    Last check: {selected.lastHealthInfo}
                  </p>
                )}
                {selected.lastSyncInfo && selected.lastSyncInfo !== "mailroom" && (
                  <p className="mt-1 text-[12px] leading-snug text-sand">
                    Last activity: {selected.lastSyncInfo}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-5 grid gap-4 min-[600px]:grid-cols-2">
              <div className="rounded-[16px] border border-white/8 bg-elevated p-4">
                <h3 className="font-display text-[14px] font-bold text-cream">
                  What it enables
                </h3>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {selected.enables.map((item) => (
                    <li key={item} className="flex gap-2 text-[12.5px] leading-snug text-sand">
                      <Check size={14} className="mt-0.5 shrink-0 text-gold" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-[16px] border border-white/8 bg-elevated p-4">
                <h3 className="flex items-center gap-1.5 font-display text-[14px] font-bold text-cream">
                  <ShieldCheck size={15} className="text-gold" /> Permission asked
                </h3>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {selected.permissions.map((item) => (
                    <li key={item} className="text-[12.5px] leading-snug text-sand">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {renderConnectControls()}
            {formError && (
              <p className="mt-4 rounded-[12px] border border-alert/30 bg-alert/10 px-3.5 py-3 text-[12.5px] leading-snug text-alert">
                {formError}
              </p>
            )}
            {formNote && (
              <p className="mt-4 rounded-[12px] border border-complete/30 bg-complete/10 px-3.5 py-3 text-[12.5px] leading-snug text-cream">
                {formNote}
              </p>
            )}

            {selected.connected && selected.id !== "email" && (
              <div className="mt-4 flex flex-col gap-2.5">
                <Button
                  variant="ghost"
                  size="md"
                  onClick={() => void checkHealth()}
                  loading={busy}
                  className="min-h-11"
                >
                  <RefreshCw size={15} />
                  {selected.id === "webhook" ? "Send test ping" : "Check connection"}
                </Button>
                {!confirmDisconnect ? (
                  <Button
                    variant="danger"
                    size="md"
                    onClick={() => setConfirmDisconnect(true)}
                    className="min-h-11"
                  >
                    <Trash2 size={15} /> Disconnect
                  </Button>
                ) : (
                  <div className="rounded-[16px] border border-alert/30 bg-alert/10 p-4">
                    <p className="text-[13.5px] font-semibold text-cream">
                      Disconnect {selected.id === "google" || selected.googleService ? "all Google services" : selected.name}?
                    </p>
                    <p className="mt-1 text-[12.5px] leading-snug text-sand">
                      {selected.id === "google" || selected.googleService
                        ? "Gmail, Calendar, Drive, and YouTube all use this one Google grant. Oretha will revoke it at Google and delete the stored tokens."
                        : "Oretha will delete the stored credential. You can reconnect later."}
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <Button
                        variant="ghost"
                        size="md"
                        onClick={() => setConfirmDisconnect(false)}
                        className="min-h-11"
                      >
                        Keep connected
                      </Button>
                      <Button
                        variant="danger"
                        size="md"
                        onClick={() => void disconnect()}
                        loading={busy}
                        className="min-h-11"
                      >
                        Yes, disconnect
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Sheet>
      <Sheet
        open={wizardOpen}
        onClose={closeWizard}
        title="Connect something"
        maxWidth="42rem"
      >
        <div className="max-h-[78dvh] overflow-y-auto pb-5 pr-1">
          {/* Progress + back */}
          <div className="flex items-center gap-3">
            {wizardStep > 1 ? (
              <button
                type="button"
                onClick={() => setWizardStep((step) => Math.max(1, step - 1))}
                className="flex min-h-11 shrink-0 items-center gap-1 rounded-full border border-white/10 bg-elevated px-3.5 text-[13px] font-semibold text-sand transition hover:text-cream"
              >
                <ArrowLeft size={15} aria-hidden /> Back
              </button>
            ) : (
              <span className="min-h-11 shrink-0" aria-hidden />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-gold">
                Step {wizardStep} of 5
              </p>
              <div
                className="mt-1.5 flex gap-1.5"
                role="progressbar"
                aria-valuenow={wizardStep}
                aria-valuemin={1}
                aria-valuemax={5}
                aria-label={`Step ${wizardStep} of 5: ${WIZARD_STEP_LABELS[wizardStep - 1]}`}
              >
                {WIZARD_STEP_LABELS.map((label, index) => (
                  <span
                    key={label}
                    className={`h-1.5 flex-1 rounded-full ${
                      index < wizardStep ? "bg-gold" : "bg-white/12"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
          <h3 className="mt-4 font-display text-[19px] font-bold text-cream">
            {WIZARD_STEP_LABELS[wizardStep - 1]}
          </h3>

          {wizardStep === 1 && (
            <div className="mt-3 flex flex-col gap-2.5">
              <p className="text-[13px] leading-snug text-sand">
                Tell Oretha what you want help with. You can connect more
                later — one at a time is fine.
              </p>
              {WIZARD_GOALS.map((goal) => (
                <button
                  key={goal.id}
                  type="button"
                  onClick={() => pickWizardGoal(goal.id)}
                  className="flex min-h-11 items-center gap-3 rounded-[16px] border border-white/8 bg-elevated p-3.5 text-left transition hover:border-gold/40 active:scale-[0.99]"
                >
                  <ConnectorIcon
                    id={goal.icon}
                    name={goal.iconName}
                    brandColor={goal.brandColor}
                    size={44}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-[14.5px] font-bold text-cream">
                      {goal.label}
                    </span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-sand">
                      {goal.detail}
                    </span>
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-sand" aria-hidden />
                </button>
              ))}
            </div>
          )}

          {wizardStep === 2 && (
            <div className="mt-3 flex flex-col gap-3">
              <label className="flex min-h-11 items-center gap-2 rounded-[14px] border border-white/10 bg-elevated px-3.5">
                <Search size={16} className="shrink-0 text-sand" aria-hidden />
                <span className="sr-only">Search all connectors</span>
                <input
                  value={wizardQuery}
                  onChange={(event) => setWizardQuery(event.target.value)}
                  placeholder="Search all connectors…"
                  className="min-w-0 flex-1 bg-transparent py-3 text-[14px] text-cream outline-none placeholder:text-clay"
                />
              </label>
              <p className="text-[12.5px] leading-snug text-sand">
                {wizardQuery.trim()
                  ? `${wizardRows.length} match${wizardRows.length === 1 ? "" : "es"} across all ${connectors.length} connectors.`
                  : wizardShowAll || !wizardGoal || wizardGoal.categories.length === 0
                    ? `All ${connectors.length} connectors.`
                    : `Recommended for “${wizardGoal.label}” first — ${wizardRows.length} shown.`}
              </p>
              {wizardRows.length === 0 ? (
                <p className="rounded-[16px] border border-white/8 bg-elevated p-4 text-[13px] text-sand">
                  No connectors match that search.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 min-[600px]:grid-cols-2">
                  {wizardRows.map((row) => (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => pickWizardConnector(row.id)}
                      className="flex min-h-[88px] items-start gap-3 rounded-[16px] border border-white/8 bg-elevated p-3.5 text-left transition hover:border-gold/40 active:scale-[0.99]"
                    >
                      <ConnectorIcon id={row.id} name={row.name} brandColor={row.brandColor} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-display text-[14.5px] font-bold leading-tight text-cream">
                          {row.name}
                        </span>
                        <span className="mt-1 line-clamp-2 block text-[12px] leading-snug text-sand">
                          {row.desc}
                        </span>
                        <span className="mt-2 flex flex-wrap items-center gap-1.5">
                          <Chip tone={statusTone(row.status)}>
                            {row.status === "connected" && <Check size={11} aria-hidden />}
                            {statusLabel(row.status)}
                          </Chip>
                          {wizardGoal?.recommended.includes(row.id) &&
                            !wizardQuery.trim() && (
                              <span className="text-[11px] font-semibold text-gold">
                                Recommended
                              </span>
                            )}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {!wizardShowAll && !wizardQuery.trim() && (
                <button
                  type="button"
                  onClick={() => setWizardShowAll(true)}
                  className="flex min-h-11 items-center justify-center rounded-full border border-white/10 px-4 text-[13px] font-semibold text-sand transition hover:text-cream"
                >
                  Show all {connectors.length} connectors
                </button>
              )}
            </div>
          )}

          {wizardStep === 3 && selected && (
            <div className="mt-3 flex flex-col gap-4">
              <div className="flex items-start gap-3.5">
                <ConnectorIcon
                  id={selected.id}
                  name={selected.name}
                  brandColor={selected.brandColor}
                  size={64}
                />
                <div className="min-w-0 flex-1">
                  <p className="font-display text-[16px] font-bold text-cream">
                    {selected.name}
                  </p>
                  <p className="mt-0.5 text-[13px] leading-snug text-sand">
                    {selected.desc}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Chip tone={statusTone(selected.status)}>
                      {statusLabel(selected.status)}
                    </Chip>
                    <Chip tone="outline">{authLabel(selected)}</Chip>
                  </div>
                  {selected.usedBy && selected.usedBy.length > 0 && (
                    <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-sand">
                      Used by
                      {selected.usedBy.map((program) => (
                        <Chip key={program.id} tone="violet">
                          {program.label}
                        </Chip>
                      ))}
                    </p>
                  )}
                </div>
              </div>
              <div className="grid gap-3 min-[600px]:grid-cols-2">
                <div className="rounded-[16px] border border-white/8 bg-elevated p-4">
                  <h4 className="font-display text-[14px] font-bold text-cream">
                    What it enables
                  </h4>
                  <ul className="mt-2 flex flex-col gap-1.5">
                    {selected.enables.map((item) => (
                      <li key={item} className="flex gap-2 text-[12.5px] leading-snug text-sand">
                        <Check size={14} className="mt-0.5 shrink-0 text-gold" aria-hidden />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-[16px] border border-white/8 bg-elevated p-4">
                  <h4 className="flex items-center gap-1.5 font-display text-[14px] font-bold text-cream">
                    <ShieldCheck size={15} className="text-gold" aria-hidden />
                    Permission you are giving
                  </h4>
                  <ul className="mt-2 flex flex-col gap-1.5">
                    {selected.permissions.map((item) => (
                      <li key={item} className="text-[12.5px] leading-snug text-sand">
                        {item}
                      </li>
                    ))}
                    {(selected.optionalScopes ?? []).map((option) => (
                      <li key={option.id} className="text-[12.5px] leading-snug text-sand">
                        Optional, off unless you turn it on: {option.label.toLowerCase()}.
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <p className="text-[12.5px] leading-snug text-sand">
                You can disconnect any time from the catalog below — Oretha
                deletes the stored credential.
              </p>
              <Button
                variant="gradient"
                size="md"
                onClick={() => setWizardStep(4)}
                className="min-h-11 w-full"
              >
                Looks right — continue
              </Button>
              <button
                type="button"
                onClick={() => setWizardStep(2)}
                className="flex min-h-11 items-center justify-center rounded-full border border-white/10 px-4 text-[13px] font-semibold text-sand transition hover:text-cream"
              >
                Pick a different connector
              </button>
            </div>
          )}

          {wizardStep === 4 && selected && (
            <div className="mt-3 flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <ConnectorIcon id={selected.id} name={selected.name} brandColor={selected.brandColor} />
                <p className="text-[13.5px] leading-snug text-sand">
                  Connecting <strong className="text-cream">{selected.name}</strong>.
                  {selected.id === "google" || selected.googleService
                    ? " Google will ask you to approve on its own screen, then bring you back here."
                    : selected.id === "email"
                      ? " The mailroom opens to finish this one."
                      : " Oretha checks your details live before saving anything."}
                </p>
              </div>
              {renderConnectControls()}
              {formError && (
                <p role="alert" className="rounded-[12px] border border-alert/30 bg-alert/10 px-3.5 py-3 text-[12.5px] leading-snug text-alert">
                  {formError}
                </p>
              )}
              {formNote && (
                <p className="rounded-[12px] border border-complete/30 bg-complete/10 px-3.5 py-3 text-[12.5px] leading-snug text-cream">
                  {formNote}
                </p>
              )}
            </div>
          )}

          {wizardStep === 5 && (
            <div className="mt-3 flex flex-col gap-4">
              <div className="rounded-[16px] border border-complete/30 bg-complete/10 p-4">
                <p className="flex items-center gap-2.5 font-display text-[15px] font-bold text-cream">
                  {selected && (
                    <ConnectorIcon
                      id={selected.icon ?? selected.id}
                      name={selected.name}
                      brandColor={selected.brandColor}
                      size={40}
                    />
                  )}
                  <Check size={17} className="text-gold" aria-hidden />
                  {selected
                    ? `${selected.name} is connected`
                    : "Connected"}
                </p>
                <p className="mt-1.5 text-[12.5px] leading-snug text-sand">
                  {wizardDoneNote ??
                    formNote ??
                    "Verified live before saving. Run the test below any time to check it again."}
                </p>
              </div>

              {selected?.id === "webhook" && webhookSecret && (
                <div className="flex flex-col gap-3">
                  <div>
                    <p className="text-[12px] font-semibold text-cream">Webhook URL</p>
                    <div className="mt-1 flex gap-2">
                      <code className="min-w-0 flex-1 break-all rounded-[12px] border border-white/10 bg-canvas p-3 text-[12px] text-sand">
                        {webhookSecret.url}
                      </code>
                      <button
                        type="button"
                        onClick={() => void copyText(webhookSecret.url, "Webhook URL")}
                        aria-label="Copy webhook URL"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border border-white/10 text-sand hover:text-cream"
                      >
                        <Copy size={16} aria-hidden />
                      </button>
                    </div>
                  </div>
                  <div>
                    <p className="text-[12px] font-semibold text-cream">
                      Secret header: {webhookSecret.header}
                    </p>
                    <div className="mt-1 flex gap-2">
                      <code className="min-w-0 flex-1 break-all rounded-[12px] border border-gold/30 bg-gold/8 p-3 text-[12px] text-cream">
                        {webhookSecret.secret}
                      </code>
                      <button
                        type="button"
                        onClick={() => void copyText(webhookSecret.secret, "Webhook secret")}
                        aria-label="Copy webhook secret"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border border-white/10 text-sand hover:text-cream"
                      >
                        <Copy size={16} aria-hidden />
                      </button>
                    </div>
                    <p className="mt-1.5 text-[12px] text-sand">
                      Copy the secret now — it is shown once and stored encrypted.
                    </p>
                  </div>
                </div>
              )}

              {selected && selected.enables.length > 0 && (
                <div className="rounded-[16px] border border-white/8 bg-elevated p-4">
                  <h4 className="font-display text-[14px] font-bold text-cream">
                    Now Oretha can
                  </h4>
                  <ul className="mt-2 flex flex-col gap-1.5">
                    {selected.enables.map((item) => (
                      <li key={item} className="flex gap-2 text-[12.5px] leading-snug text-sand">
                        <Check size={14} className="mt-0.5 shrink-0 text-gold" aria-hidden />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {selected && selected.id !== "email" && (
                <Button
                  variant="ghost"
                  size="md"
                  onClick={() => void checkHealth()}
                  loading={busy}
                  className="min-h-11 w-full"
                >
                  <RefreshCw size={15} aria-hidden />
                  {selected.id === "webhook"
                    ? "Send a test ping"
                    : "Run a live test"}
                </Button>
              )}
              {formError && (
                <p role="alert" className="rounded-[12px] border border-alert/30 bg-alert/10 px-3.5 py-3 text-[12.5px] leading-snug text-alert">
                  {formError}
                </p>
              )}
              {formNote && !wizardDoneNote && (
                <p className="rounded-[12px] border border-complete/30 bg-complete/10 px-3.5 py-3 text-[12.5px] leading-snug text-cream">
                  {formNote}
                </p>
              )}

              <div className="grid grid-cols-1 gap-2.5 min-[600px]:grid-cols-2">
                <Button
                  variant="ghost"
                  size="md"
                  onClick={() => openWizard()}
                  className="min-h-11"
                >
                  Connect another
                </Button>
                <Button
                  variant="gradient"
                  size="md"
                  onClick={closeWizard}
                  className="min-h-11"
                >
                  Done
                </Button>
              </div>
            </div>
          )}
        </div>
      </Sheet>
    </section>
  );
}
