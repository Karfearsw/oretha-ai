"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { OrethaIcon, type OrethaIconName } from "@/components/brand/OrethaIcon";
import { GlassLens } from "@/components/liquid-glass/glass-lens";

export const TABS: { href: string; label: string; icon: OrethaIconName }[] = [
  { href: "/hub", label: "Hub", icon: "hub" },
  { href: "/chats", label: "Chats", icon: "chats" },
  { href: "/office", label: "Office", icon: "office" },
  { href: "/media", label: "Lab", icon: "media" },
  { href: "/profile", label: "You", icon: "profile" },
];

export function BottomNav() {
  const pathname = usePathname();
  const isActive = (href: string) => pathname.startsWith(href);
  // Office is the FAB slot, not a rendered link, so it has no lens target.
  const activeHref = TABS.find((t) => t.href !== "/office" && isActive(t.href))?.href ?? null;

  return (
    <nav
      data-glass-host
      className="glass-bar fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[32rem] border-t border-white/8"
      style={{ paddingBottom: "var(--safe-bottom)" }}
      aria-label="Primary"
    >
      <GlassLens value={activeHref} />
      <div className="grid grid-cols-5">
        {TABS.map((tab, i) => {
          const active = isActive(tab.href);
          if (i === 2) return <div key="fab-slot" className="pointer-events-none" aria-hidden />;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              role="tab"
              aria-selected={active}
              className={`relative flex h-16 flex-col items-center justify-center gap-1 transition active:scale-95 ${active ? "" : "opacity-80"}`}
              aria-current={active ? "page" : undefined}
            >
              {active && (
                <span
                  aria-hidden
                  data-glass-highlight
                  className="absolute inset-0 rounded-full bg-gold/15 [[data-glass-moving]_&]:opacity-0"
                />
              )}
              <span className="relative z-20 flex">
                <OrethaIcon name={tab.icon} size={22} tone={active ? "gold" : "clay"} active={active} glow={active} />
              </span>
              <span className={`relative z-20 text-[10px] font-medium ${active ? "text-gold" : "text-clay"}`}>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
