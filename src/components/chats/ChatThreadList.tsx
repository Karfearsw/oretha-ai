"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { AgentAvatar } from "@/components/ui/Avatar";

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

/**
 * The conversation list, shared by the Chats page (compact + medium) and
 * the list pane beside an open conversation (medium and up). Same rows,
 * same data source — only the surrounding chrome changes.
 */
export function ChatThreadList({
  activeThreadId,
  variant = "page",
}: {
  activeThreadId?: string;
  variant?: "page" | "pane";
}) {
  const router = useRouter();
  const [threads, setThreads] = useState<ThreadRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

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

  const list = (
    <div
      className={
        variant === "pane"
          ? "flex flex-col gap-1 px-2 pb-4"
          : "flex flex-col divide-y divide-white/6"
      }
    >
      {loading ? (
        <p className="py-10 text-center text-[13px] text-sand">Loading…</p>
      ) : threads.length === 0 ? (
        <div className="rounded-[16px] border border-dashed border-white/10 p-6 text-center">
          <p className="text-[13px] leading-snug text-sand">
            No conversations yet. Say something — she already knows your files,
            your rules, and your memory.
          </p>
        </div>
      ) : (
        threads.map((t) => {
          const active = t.id === activeThreadId || t.slug === activeThreadId;
          return (
            <Link
              key={t.id}
              href={`/chats/${t.id}`}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 py-3 motion-safe:transition-colors ${
                variant === "pane"
                  ? `rounded-[14px] px-2.5 ${active ? "bg-gold/12 shadow-[inset_0_0_0_1px_rgba(212,160,23,0.22)]" : "hover:bg-white/6"}`
                  : "active:bg-white/4"
              }`}
            >
              <span className="relative shrink-0">
                <AgentAvatar agentId="oretha" name="Oretha" size={46} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate font-display text-[15px] font-bold text-cream">
                    {t.title}
                  </span>
                  <span className="shrink-0 text-[11px] text-sand">
                    {timeAgo(t.updatedAt)}
                  </span>
                </span>
                <span className="mt-0.5 block truncate text-[13px] text-sand">
                  {t.preview || "New conversation"}
                </span>
              </span>
            </Link>
          );
        })
      )}
    </div>
  );

  if (variant === "page") return list;

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex items-center justify-between px-4 pb-2 pt-[calc(1rem+var(--safe-top))]">
        <h2 className="font-display text-[20px] font-bold text-cream">Chats</h2>
        <button
          aria-label="New chat"
          onClick={newChat}
          disabled={creating}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-gold text-canvas disabled:opacity-60"
        >
          <Plus size={18} />
        </button>
      </div>
      {list}
    </div>
  );
}
