"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  Plus,
  Pin,
  Check,
  Download,
  Trash2,
  X,
} from "lucide-react";
import { AgentAvatar } from "@/components/ui/Avatar";
import { Chip, StatusDot } from "@/components/ui/Chip";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { AgentDetailSheet } from "@/components/chats/AgentDetailSheet";
import { AGENTS } from "@/lib/mock/agents";
import type { Agent } from "@/lib/types";

interface ThreadRow {
  id: string;
  slug: string;
  title: string;
  updatedAt: string;
  preview: string;
}

function timeAgo(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

export default function ChatsPage() {
  const router = useRouter();
  const [detail, setDetail] = useState<Agent | null>(null);
  const [threads, setThreads] = useState<ThreadRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  /* Chat management (2026-12-12): select mode for mass delete/export. */
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmIds, setConfirmIds] = useState<string[] | null>(null);
  const [acting, setActing] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/threads");
    if (res.ok) setThreads((await res.json()).threads ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function newChat() {
    if (creating) return;
    setCreating(true);
    try {
      const res = await fetch("/api/threads", { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        router.push(`/chats/${data.thread.id}`);
      }
    } finally {
      setCreating(false);
    }
  }

  function flash(text: string) {
    setNote(text);
    setTimeout(() => setNote(null), 5000);
  }

  function exitSelect() {
    setSelectMode(false);
    setSelected(new Set());
  }

  function toggleSelected(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function deleteChats(ids: string[]) {
    if (acting || ids.length === 0) return;
    setActing(true);
    try {
      const res =
        ids.length === 1
          ? await fetch(`/api/threads/${ids[0]}`, { method: "DELETE" })
          : await fetch("/api/threads/bulk-delete", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ ids }),
            });
      if (res.ok) {
        setThreads((t) => t.filter((row) => !ids.includes(row.id)));
        flash(
          ids.length === 1
            ? "Chat deleted."
            : `${ids.length} chats deleted.`,
        );
        exitSelect();
      } else {
        flash("Delete failed — try again.");
      }
    } catch {
      flash("Delete failed — network hiccup.");
    } finally {
      setActing(false);
      setConfirmIds(null);
    }
  }

  async function exportChats(ids: string[], format: "md" | "json") {
    if (acting || ids.length === 0) return;
    setActing(true);
    try {
      const res = await fetch("/api/threads/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids, format }),
      });
      if (!res.ok) {
        flash("Export failed — try again.");
        return;
      }
      const blob = await res.blob();
      const disposition = res.headers.get("content-disposition") ?? "";
      const name =
        disposition.match(/filename="([^"]+)"/)?.[1] ??
        `oretha-chats.${format}`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
      flash(
        ids.length === 1
          ? "Chat exported."
          : `${ids.length} chats exported.`,
      );
    } catch {
      flash("Export failed — network hiccup.");
    } finally {
      setActing(false);
    }
  }

  const recent = AGENTS.filter((a) => a.pinned);

  return (
    <main className="pad-safe-top flex flex-col px-4 pt-2">
      <header className="flex items-center justify-between">
        <h1 className="font-display text-[26px] font-bold text-cream">
          {selectMode ? `${selected.size} selected` : "Chats"}
        </h1>
        <div className="flex items-center gap-2">
          {selectMode ? (
            <>
              <button
                onClick={() =>
                  setSelected(
                    selected.size === threads.length
                      ? new Set()
                      : new Set(threads.map((t) => t.id)),
                  )
                }
                className="rounded-full bg-elevated px-3.5 py-2 text-[12.5px] font-semibold text-sand"
              >
                {selected.size === threads.length ? "None" : "Select all"}
              </button>
              <button
                aria-label="Exit select mode"
                onClick={exitSelect}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-elevated text-sand min-[600px]:h-11 min-[600px]:w-11"
              >
                <X size={18} />
              </button>
            </>
          ) : (
            <>
              {threads.length > 0 && (
                <button
                  onClick={() => setSelectMode(true)}
                  className="rounded-full bg-elevated px-3.5 py-2 text-[12.5px] font-semibold text-sand"
                >
                  Select
                </button>
              )}
              <button
                aria-label="Search chats"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-elevated text-sand min-[600px]:h-11 min-[600px]:w-11"
              >
                <Search size={18} />
              </button>
              <button
                aria-label="New chat"
                onClick={newChat}
                disabled={creating}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-gold text-canvas disabled:opacity-60 min-[600px]:h-11 min-[600px]:w-11"
              >
                <Plus size={18} />
              </button>
            </>
          )}
        </div>
      </header>

      {note && (
        <p className="mt-3 rounded-[12px] border border-violet/30 bg-violet/10 px-3 py-2 text-center text-[12px] text-[#c4b5fd]">
          {note}
        </p>
      )}

      {selectMode && selected.size > 0 && (
        <div className="mt-3 flex gap-2">
          <button
            disabled={acting}
            onClick={() => exportChats([...selected], "md")}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-[12px] border border-white/10 bg-elevated py-2.5 text-[13px] font-semibold text-cream disabled:opacity-50"
          >
            <Download size={15} /> Markdown
          </button>
          <button
            disabled={acting}
            onClick={() => exportChats([...selected], "json")}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-[12px] border border-white/10 bg-elevated py-2.5 text-[13px] font-semibold text-cream disabled:opacity-50"
          >
            <Download size={15} /> JSON
          </button>
          <button
            disabled={acting}
            onClick={() => setConfirmIds([...selected])}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-[12px] border border-alert/30 bg-alert/10 py-2.5 text-[13px] font-semibold text-alert disabled:opacity-50"
          >
            <Trash2 size={15} /> Delete
          </button>
        </div>
      )}

      <div className="mt-4 flex flex-col divide-y divide-white/6">
        {loading ? (
          <p className="py-10 text-center text-[13px] text-clay">Loading…</p>
        ) : threads.length === 0 ? (
          <div className="rounded-[16px] border border-dashed border-white/10 p-6 text-center">
            <p className="text-[13px] leading-snug text-sand">
              No conversations yet. Say something — she already knows your
              files, your rules, and your memory.
            </p>
          </div>
        ) : (
          threads.map((t) => {
            const isSelected = selected.has(t.id);
            const rowInner = (
              <>
                {selectMode ? (
                  <span
                    aria-hidden
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                      isSelected
                        ? "border-gold bg-gold text-canvas"
                        : "border-white/25 text-transparent"
                    }`}
                  >
                    <Check size={14} strokeWidth={3} />
                  </span>
                ) : (
                  <span className="relative">
                    <AgentAvatar agentId="oretha" name="Oretha" size={46} />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate font-display text-[15px] font-bold text-cream">
                      {t.title}
                    </span>
                    <span className="shrink-0 text-[11px] text-clay">
                      {timeAgo(t.updatedAt)}
                    </span>
                  </span>
                  <span className="mt-0.5 block truncate text-[13px] text-sand">
                    {t.preview || "New conversation"}
                  </span>
                </span>
              </>
            );
            return selectMode ? (
              <button
                key={t.id}
                onClick={() => toggleSelected(t.id)}
                aria-pressed={isSelected}
                className="flex w-full items-center gap-3 py-3 text-left transition active:bg-white/4"
              >
                {rowInner}
              </button>
            ) : (
              <div key={t.id} className="flex items-center gap-1">
                <Link
                  href={`/chats/${t.id}`}
                  className="flex min-w-0 flex-1 items-center gap-3 py-3 transition active:bg-white/4"
                >
                  {rowInner}
                </Link>
                <button
                  aria-label={`Delete chat ${t.title}`}
                  onClick={() => setConfirmIds([t.id])}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-clay transition active:bg-alert/10 active:text-alert"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            );
          })
        )}
      </div>

      <section aria-label="Recent agents" className="mt-5">
        <h2 className="mb-2.5 font-display text-[16px] font-bold text-cream">
          Quick launch
        </h2>
        <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 min-[600px]:mx-0 min-[600px]:grid min-[600px]:grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))] min-[600px]:overflow-visible min-[600px]:px-0">
          {recent.map((a) => (
            <button
              key={a.id}
              onClick={() => setDetail(a)}
              className="flex w-[104px] shrink-0 flex-col items-center gap-1.5 rounded-[16px] border border-white/8 bg-elevated p-3 transition active:scale-[0.97] min-[600px]:w-auto"
            >
              <AgentAvatar agentId={a.id} name={a.name} size={44} status={a.status} />
              <span className="truncate text-[12px] font-semibold text-cream">
                {a.name}
              </span>
              <span className="line-clamp-1 text-[10.5px] text-clay">
                {a.role}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section aria-label="Agent gallery" className="mt-5">
        <h2 className="mb-2.5 font-display text-[16px] font-bold text-cream">
          Agent Gallery
        </h2>
        <div className="grid grid-cols-1 gap-2.5 min-[1200px]:grid-cols-2">
          {AGENTS.map((a) => (
            <div
              key={a.id}
              className="flex items-center gap-3 rounded-[16px] border border-white/8 bg-elevated p-3.5"
            >
              <AgentAvatar agentId={a.id} name={a.name} size={44} status={a.status} />
              <button
                onClick={() => setDetail(a)}
                className="min-w-0 flex-1 text-left"
              >
                <span className="flex items-center gap-2">
                  <span className="truncate font-display text-[15px] font-bold text-cream">
                    {a.name}
                  </span>
                  <Chip tone="violet">{a.domain}</Chip>
                </span>
                <span className="mt-0.5 line-clamp-1 block text-[12.5px] text-sand">
                  {a.description}
                </span>
              </button>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <Button size="sm" variant="primary" onClick={newChat}>
                  Launch
                </Button>
                <span className="flex items-center gap-1 text-[10.5px] text-clay">
                  <Pin size={10} className={a.pinned ? "text-gold" : ""} />
                  {a.pinned ? "Pinned" : "Pin"}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="mt-5 mb-2">
        <button
          onClick={newChat}
          className="flex w-full items-center gap-3 rounded-full border border-white/10 bg-elevated px-4 py-3.5 text-[15px] text-clay"
        >
          <Plus size={18} />
          Message {detail?.name ?? "Oretha"}…
        </button>
      </div>

      <Sheet open={detail !== null} onClose={() => setDetail(null)} title={detail?.name}>
        {detail && <AgentDetailSheet agent={detail} onLaunch={newChat} />}
      </Sheet>

      {/* Delete confirmation — single or mass, always explicit. */}
      <Sheet
        open={confirmIds !== null}
        onClose={() => setConfirmIds(null)}
        title={
          confirmIds && confirmIds.length > 1
            ? `Delete ${confirmIds.length} chats?`
            : "Delete this chat?"
        }
      >
        <div className="flex flex-col gap-2.5 pb-4">
          <p className="text-[13.5px] leading-snug text-sand">
            Gone for good — thread and history. Export first if you want a
            copy.
          </p>
          <button
            disabled={acting}
            onClick={() => confirmIds && deleteChats(confirmIds)}
            className="w-full rounded-[12px] bg-alert py-3 text-[14px] font-bold text-white disabled:opacity-50"
          >
            {acting
              ? "Deleting…"
              : confirmIds && confirmIds.length > 1
                ? `Delete ${confirmIds.length} chats`
                : "Delete chat"}
          </button>
          <button
            disabled={acting}
            onClick={() => setConfirmIds(null)}
            className="w-full rounded-[12px] border border-white/10 py-3 text-[14px] font-semibold text-sand disabled:opacity-50"
          >
            Keep {confirmIds && confirmIds.length > 1 ? "them" : "it"}
          </button>
        </div>
      </Sheet>
    </main>
  );
}
