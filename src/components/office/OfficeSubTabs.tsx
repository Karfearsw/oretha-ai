"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { OrethaIcon } from "@/components/brand/OrethaIcon";
import {
  OFFICE_DESTINATIONS,
  isDestinationActive,
} from "@/components/layout/navigation";

export function OfficeSubTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Office sections" className="adaptive-nav no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 min-[840px]:hidden">
      {OFFICE_DESTINATIONS.map((tab) => {
        const active = isDestinationActive(pathname, tab);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-[13.5px] font-semibold transition min-[600px]:h-11 ${active ? "bg-gold text-[#0a0a0b]" : "bg-elevated text-sand"}`}
          >
            <OrethaIcon name={tab.icon} size={16} tone={active ? "ink" : "sand"} active={active} />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
