"use client";

/* MCP servers tab of the Connections hub.
 *
 * Plain language: an MCP server is a small program that gives Oretha
 * extra tools. Oretha does not run them yet — this tab lets people
 * browse known servers and save a setup (command or web address plus
 * keys, encrypted) so it is ready when the runtime rolls out. Saved
 * servers always read "Saved · not running yet", never Connected. */

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { ConnectorIcon } from "./ConnectorIcon";

interface McpCatalogRow {
  id: string;
  name: string;
  desc: string;
  icon: string;
  brandColor: string;
  availability: "config" | "coming_soon";
  transport: "stdio" | "http";
  exampleTarget: string;
  exampleArgs: string;
  envKeys: string[];
  enables: string[];
  setupSteps: string[];
  docsUrl?: string;
}

interface McpServerRow {
  id: string;
  name: string;
  catalogId: string | null;
  transport: "stdio" | "http";
  target: string;
  args: string;
  envKeys: string[];
  status: "saved";
  lastHealthInfo: string | null;
}

interface EnvRow {
  key: string;
  value: string;
}

const inputClass =
  "min-h-11 w-full rounded-[14px] border border-white/10 bg-canvas px-3.5 py-3 text-[14px] text-cream outline-none placeholder:text-clay focus:border-gold/60";

export function McpServersSection() {
  const [catalog, setCatalog] = useState<McpCatalogRow[]>([]);
  const [servers, setServers] = useState<McpServerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [setupPending, setSetupPending] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [formCatalogId, setFormCatalogId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [transport, setTransport] = useState<"stdio" | "http">("stdio");
  const [target, setTarget] = useState("");
  const [args, setArgs] = useState("");
  const [envRows, setEnvRows] = useState<EnvRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [healthNote, setHealthNote] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const data = await fetch("/api/connectors/mcp")
      .then(async (res) => {
        if (!res.ok) throw new Error("load_failed");
        return res.json();
      })
      .catch(() => null);
    if (Array.isArray(data?.catalog)) {
      setCatalog(data.catalog);
      setServers(Array.isArray(data.servers) ? data.servers : []);
      setSetupPending(Boolean(data.setupPending));
      setLoadError(null);
    } else {
      setLoadError("MCP servers could not load — try again in a moment.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function startFromCatalog(entry: McpCatalogRow) {
    setFormCatalogId(entry.id);
    setName(entry.name.replace(/ \(MCP\)$/, ""));
    setTransport(entry.transport);
    setTarget(entry.exampleTarget);
    setArgs(entry.exampleArgs);
    setEnvRows(entry.envKeys.map((key) => ({ key, value: "" })));
    setFormError(null);
    setNote(null);
    setFormOpen(true);
  }

  function startCustom() {
    setFormCatalogId(null);
    setName("");
    setTransport("stdio");
    setTarget("");
    setArgs("");
    setEnvRows([]);
    setFormError(null);
    setNote(null);
    setFormOpen(true);
  }

  async function save() {
    if (busy) return;
    setBusy(true);
    setFormError(null);
    try {
      const env: Record<string, string> = {};
      for (const row of envRows) {
        if (row.key.trim()) env[row.key.trim()] = row.value;
      }
      const res = await fetch("/api/connectors/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          catalogId: formCatalogId,
          transport,
          target,
          args,
          env,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setFormError(data?.error ?? "That setup did not save — check it and try again.");
        return;
      }
      setFormOpen(false);
      setNote(
        `${name} saved. It is not running yet — Oretha will offer it when the MCP runtime rolls out.`,
      );
      await load();
    } catch {
      setFormError("Save failed — check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function checkHealth(server: McpServerRow) {
    const res = await fetch("/api/connectors/mcp", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: server.id }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    setHealthNote((current) => ({
      ...current,
      [server.id]:
        data?.info ??
        "Saved and ready. Oretha does not run MCP servers yet, so nothing was contacted.",
    }));
  }

  async function remove(server: McpServerRow) {
    const res = await fetch(
      `/api/connectors/mcp?id=${encodeURIComponent(server.id)}`,
      { method: "DELETE" },
    ).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    setConfirmDeleteId(null);
    if (data?.ok) {
      setNote(`${server.name} removed. Oretha deleted the saved setup and its encrypted keys.`);
      await load();
    } else {
      setNote("Remove failed — try again.");
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-32 items-center justify-center rounded-[18px] border border-white/8 bg-elevated text-sand">
        <Loader2 size={18} className="mr-2 animate-spin" aria-hidden /> Loading MCP servers…
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[13px] leading-snug text-sand">
        MCP servers are small programs that give Oretha extra tools — files,
        GitHub, a database. Oretha does not run them yet: save a setup now
        (keys encrypted) and it is ready when the runtime rolls out. Nothing
        here claims to be connected.
      </p>

      {loadError && (
        <p className="rounded-[14px] border border-alert/30 bg-alert/10 px-3.5 py-3 text-[13px] text-alert">
          {loadError}
        </p>
      )}
      {setupPending && (
        <p className="rounded-[14px] border border-violet/30 bg-violet/10 px-3.5 py-3 text-[13px] leading-snug text-cream">
          Setup is still finishing — you can browse the servers below, and
          saving opens again in a minute.
        </p>
      )}
      {note && (
        <p className="rounded-[14px] border border-complete/30 bg-complete/10 px-3.5 py-3 text-[13px] leading-snug text-cream">
          {note}
        </p>
      )}

      {servers.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <h3 className="pt-1 font-display text-[14px] font-bold text-cream">
            Your saved servers
          </h3>
          {servers.map((server) => {
            const entry = catalog.find((row) => row.id === server.catalogId);
            return (
              <div
                key={server.id}
                className="rounded-[18px] border border-white/8 bg-elevated p-3.5"
              >
                <div className="flex items-start gap-3">
                  <ConnectorIcon
                    id={entry?.icon ?? "mcp-custom"}
                    name={server.name}
                    brandColor={entry?.brandColor ?? "#7c5cff"}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-[14.5px] font-bold leading-tight text-cream">
                      {server.name}
                    </p>
                    <p className="mt-1 break-all font-mono text-[11.5px] leading-snug text-sand">
                      {server.transport === "stdio"
                        ? `${server.target} ${server.args}`.trim()
                        : server.target}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Chip tone="violet">Saved · not running yet</Chip>
                      {server.envKeys.map((key) => (
                        <Chip key={key} tone="outline">
                          {key}
                        </Chip>
                      ))}
                    </div>
                    {(healthNote[server.id] ?? server.lastHealthInfo) && (
                      <p className="mt-2 text-[12px] leading-snug text-sand">
                        {healthNote[server.id] ?? server.lastHealthInfo}
                      </p>
                    )}
                  </div>
                </div>
                {confirmDeleteId === server.id ? (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Button
                      variant="ghost"
                      size="md"
                      onClick={() => setConfirmDeleteId(null)}
                      className="min-h-11"
                    >
                      Keep it
                    </Button>
                    <Button
                      variant="danger"
                      size="md"
                      onClick={() => void remove(server)}
                      className="min-h-11"
                    >
                      Yes, remove
                    </Button>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void checkHealth(server)}
                      className="flex min-h-11 items-center gap-1.5 rounded-full border border-white/10 px-4 text-[13px] font-semibold text-sand transition hover:text-cream"
                    >
                      <RefreshCw size={14} aria-hidden /> Check status
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(server.id)}
                      className="flex min-h-11 items-center gap-1.5 rounded-full border border-alert/30 px-4 text-[13px] font-semibold text-alert transition hover:bg-alert/10"
                    >
                      <Trash2 size={14} aria-hidden /> Remove
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between gap-3 pt-1">
        <h3 className="font-display text-[14px] font-bold text-cream">
          Known MCP servers
        </h3>
        <button
          type="button"
          onClick={startCustom}
          className="flex min-h-11 items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-4 text-[13px] font-semibold text-gold transition hover:bg-gold/15"
        >
          <Plus size={15} aria-hidden /> Add your own
        </button>
      </div>

      <div className="grid grid-cols-1 gap-2.5 min-[600px]:grid-cols-2 min-[1024px]:grid-cols-3">
        {catalog.map((entry) => {
          const open = openId === entry.id;
          return (
            <div
              key={entry.id}
              className="flex flex-col rounded-[18px] border border-white/8 bg-elevated p-3.5"
            >
              <button
                type="button"
                onClick={() => setOpenId(open ? null : entry.id)}
                aria-expanded={open}
                className="flex min-h-11 items-start gap-3 text-left"
              >
                <ConnectorIcon id={entry.icon} name={entry.name} brandColor={entry.brandColor} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-2">
                    <span className="font-display text-[14.5px] font-bold leading-tight text-cream">
                      {entry.name}
                    </span>
                    <ChevronDown
                      size={16}
                      aria-hidden
                      className={`mt-0.5 shrink-0 text-sand transition ${open ? "rotate-180" : ""}`}
                    />
                  </span>
                  <span className="mt-1 block text-[12px] leading-snug text-sand">
                    {entry.desc}
                  </span>
                  <span className="mt-2 block">
                    {entry.availability === "config" ? (
                      <Chip tone="gold">Available via config</Chip>
                    ) : (
                      <Chip tone="neutral">Coming soon</Chip>
                    )}
                  </span>
                </span>
              </button>
              {open && (
                <div className="mt-3 flex flex-col gap-3 border-t border-white/8 pt-3">
                  <ul className="flex flex-col gap-1.5">
                    {entry.enables.map((item) => (
                      <li key={item} className="flex gap-2 text-[12.5px] leading-snug text-sand">
                        <Check size={14} className="mt-0.5 shrink-0 text-gold" aria-hidden />
                        {item}
                      </li>
                    ))}
                  </ul>
                  <ol className="list-decimal space-y-1.5 pl-5 text-[12.5px] leading-snug text-sand">
                    {entry.setupSteps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                  <p className="break-all rounded-[12px] border border-white/10 bg-canvas p-3 font-mono text-[11.5px] leading-snug text-sand">
                    {entry.exampleTarget} {entry.exampleArgs}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {entry.availability === "config" && (
                      <Button
                        variant="gradient"
                        size="md"
                        onClick={() => startFromCatalog(entry)}
                        className="min-h-11"
                      >
                        Save this setup
                      </Button>
                    )}
                    {entry.docsUrl && (
                      <a
                        href={entry.docsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/10 px-4 text-[13px] font-semibold text-sand hover:text-cream"
                      >
                        Server guide <ExternalLink size={13} aria-hidden />
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {formOpen && (
        <form
          className="flex flex-col gap-3 rounded-[18px] border border-gold/25 bg-elevated p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <h3 className="font-display text-[15px] font-bold text-cream">
            {formCatalogId ? "Save this MCP server" : "Add your own MCP server"}
          </h3>
          <p className="text-[12.5px] leading-snug text-sand">
            Saved setups are stored encrypted and are not running yet. Keys
            are never shown again after saving.
          </p>
          <label className="flex flex-col gap-1.5">
            <span className="text-[12.5px] font-semibold text-cream">Name</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="My server"
              className={inputClass}
            />
          </label>
          <div className="flex flex-col gap-1.5">
            <span className="text-[12.5px] font-semibold text-cream">How it runs</span>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="How it runs">
              {(
                [
                  { value: "stdio", label: "Command on a computer" },
                  { value: "http", label: "Web address" },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={transport === option.value}
                  onClick={() => setTransport(option.value)}
                  className={`min-h-11 rounded-[14px] border px-3 text-[13px] font-semibold transition ${
                    transport === option.value
                      ? "border-gold/60 bg-gold/15 text-gold"
                      : "border-white/10 bg-canvas text-sand hover:text-cream"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-[12.5px] font-semibold text-cream">
              {transport === "stdio" ? "Command" : "Web address"}
            </span>
            <input
              value={target}
              onChange={(event) => setTarget(event.target.value)}
              placeholder={transport === "stdio" ? "npx" : "https://example.com/mcp"}
              autoComplete="off"
              className={`${inputClass} font-mono text-[13px]`}
            />
          </label>
          {transport === "stdio" && (
            <label className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-semibold text-cream">
                Arguments <span className="font-normal text-sand">(optional)</span>
              </span>
              <input
                value={args}
                onChange={(event) => setArgs(event.target.value)}
                placeholder="-y @modelcontextprotocol/server-filesystem /path/to/folder"
                autoComplete="off"
                className={`${inputClass} font-mono text-[13px]`}
              />
            </label>
          )}
          <div className="flex flex-col gap-2">
            <span className="text-[12.5px] font-semibold text-cream">
              Keys it needs <span className="font-normal text-sand">(optional, encrypted)</span>
            </span>
            {envRows.map((row, index) => (
              <div key={index} className="flex gap-2">
                <input
                  value={row.key}
                  onChange={(event) =>
                    setEnvRows((current) =>
                      current.map((item, i) =>
                        i === index ? { ...item, key: event.target.value } : item,
                      ),
                    )
                  }
                  placeholder="KEY_NAME"
                  autoComplete="off"
                  aria-label="Key name"
                  className={`${inputClass} min-w-0 flex-1 font-mono text-[12.5px]`}
                />
                <input
                  type="password"
                  value={row.value}
                  onChange={(event) =>
                    setEnvRows((current) =>
                      current.map((item, i) =>
                        i === index ? { ...item, value: event.target.value } : item,
                      ),
                    )
                  }
                  placeholder="Value"
                  autoComplete="off"
                  aria-label={`Value for ${row.key || "key"}`}
                  className={`${inputClass} min-w-0 flex-1 font-mono text-[12.5px]`}
                />
                <button
                  type="button"
                  aria-label="Remove this key"
                  onClick={() =>
                    setEnvRows((current) => current.filter((_, i) => i !== index))
                  }
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-white/10 text-sand hover:text-cream"
                >
                  <Trash2 size={15} aria-hidden />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setEnvRows((current) => [...current, { key: "", value: "" }])}
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-white/10 px-4 text-[13px] font-semibold text-sand transition hover:text-cream"
            >
              <Plus size={15} aria-hidden /> Add a key
            </button>
          </div>
          {formError && (
            <p role="alert" className="rounded-[12px] border border-alert/30 bg-alert/10 px-3.5 py-3 text-[12.5px] leading-snug text-alert">
              {formError}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="ghost"
              size="md"
              onClick={() => setFormOpen(false)}
              className="min-h-11"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="gradient"
              size="md"
              loading={busy}
              disabled={busy || !name.trim() || !target.trim()}
              className="min-h-11"
            >
              Save setup
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
