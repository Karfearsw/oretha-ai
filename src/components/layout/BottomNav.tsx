"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { OrethaIcon } from "@/components/brand/OrethaIcon";
import {
  PRIMARY_DESTINATIONS,
  isDestinationActive,
} from "@/components/layout/navigation";

/** Back-compat export; the destinations model lives in navigation.ts. */
export const TABS = PRIMARY_DESTINATIONS;

/**
 * Compact chrome (<600px): the bottom tab bar, unchanged from the phone
 * design — four destinations around the centre quick-actions slot.
 * At 600px+ the rail/sidebar (SideNav) takes over and this hides.
 */
export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      className="adaptive-nav glass-bar fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[32rem] border-t border-white/8 min-[600px]:hidden"
      style={{ paddingBottom: "var(--safe-bottom)" }}
      aria-label="Primary"
    >
      <div className="grid grid-cols-5">
        {PRIMARY_DESTINATIONS.map((tab, i) => {
          const active = isDestinationActive(pathname, tab);
          if (i === 2) return <div key="fab-slot" className="pointer-events-none" aria-hidden />;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`flex h-16 flex-col items-center justify-center gap-1 transition active:scale-95 ${active ? "" : "opacity-80"}`}
              aria-current={active ? "page" : undefined}
            >
              <OrethaIcon name={tab.icon} size={22} tone={active ? "gold" : "clay"} active={active} glow={active} />
              <span className={`text-[10px] font-medium ${active ? "text-gold" : "text-clay"}`}>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
