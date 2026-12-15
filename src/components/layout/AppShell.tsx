"use client";

import { createContext, useContext } from "react";
import { usePathname } from "next/navigation";
import { BottomNav } from "@/components/layout/BottomNav";
import { SideNav } from "@/components/layout/SideNav";
import { FloatingActionButton } from "@/components/layout/FloatingActionButton";
import { ChatThreadList } from "@/components/chats/ChatThreadList";
import type { SessionUser } from "@/lib/auth";

const UserContext = createContext<SessionUser | null>(null);

/** Read the signed-in user anywhere inside the app shell. */
export function useSessionUser() {
  return useContext(UserContext);
}

function useChatDetail() {
  const pathname = usePathname();
  const match = pathname.match(/^\/chats\/(?!agents$)(.+)$/);
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * Adaptive shell — one destinations model, chrome by width class:
 * - Compact (<600px): bottom tab bar + FAB, 512px column, exactly the
 *   phone design (chat detail hides chrome, as before).
 * - Medium (600–839px): left navigation rail; chat detail gains a
 *   conversation list pane beside the open thread.
 * - Expanded/large (840px+): full sidebar with grouped Office section;
 *   content capped at 1200px so cards never stretch on wide monitors.
 */
export function AppShell({
  children,
  user,
}: {
  children: React.ReactNode;
  user: SessionUser;
}) {
  const chatThreadId = useChatDetail();
  const chatDetail = chatThreadId !== null;

  return (
    <UserContext.Provider value={user}>
      <div className="adaptive-shell relative mx-auto grid min-h-dvh w-full max-w-[32rem] grid-cols-1 min-[600px]:max-w-none min-[600px]:grid-cols-[5.5rem_minmax(0,1fr)] min-[840px]:grid-cols-[16rem_minmax(0,1fr)]">
        <SideNav user={user} />

        <div
          className={
            chatDetail
              ? "adaptive-chat-layout relative grid min-w-0 grid-cols-1 min-[600px]:grid-cols-[14rem_minmax(0,1fr)] min-[840px]:grid-cols-[18rem_minmax(0,1fr)]"
              : "relative min-w-0"
          }
        >
          {chatDetail && (
            <aside
              aria-label="Conversations"
              className="sticky top-0 hidden h-dvh min-h-0 overflow-y-auto border-r border-white/8 min-[600px]:block"
            >
              <ChatThreadList variant="pane" activeThreadId={chatThreadId} />
            </aside>
          )}

          <div
            className={`adaptive-content relative mx-auto flex min-h-dvh w-full min-w-0 max-w-[75rem] flex-col ${
              chatDetail ? "adaptive-chat-content" : ""
            }`}
          >
            <div
              className={
                chatDetail
                  ? "flex min-h-dvh flex-col"
                  : "pad-safe-bottom-nav min-[600px]:pb-24"
              }
            >
              {children}
            </div>
          </div>
        </div>

        {!chatDetail && (
          <>
            <BottomNav />
            <FloatingActionButton />
          </>
        )}
      </div>
    </UserContext.Provider>
  );
}
