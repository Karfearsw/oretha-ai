"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { OrethaIcon } from "@/components/brand/OrethaIcon";
import { OrethaMark } from "@/components/ui/OrethaMark";
import {
  OFFICE_DESTINATIONS,
  PRIMARY_DESTINATIONS,
  isDestinationActive,
  type Destination,
} from "@/components/layout/navigation";
import type { SessionUser } from "@/lib/auth";

function NavLink({
  destination,
  pathname,
  grouped = false,
}: {
  destination: Destination;
  pathname: string;
  grouped?: boolean;
}) {
  const active = isDestinationActive(pathname, destination);
  return (
    <Link
      href={destination.href}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-11 items-center justify-center gap-1 rounded-[14px] px-2 py-2 text-[10px] font-semibold motion-safe:transition-colors min-[840px]:justify-start min-[840px]:gap-3 min-[840px]:px-3 min-[840px]:text-[14px] ${
        grouped ? "min-[840px]:text-[13.5px]" : ""
      } ${
        active
          ? "bg-gold/12 text-[color:var(--gold-ink)] shadow-[inset_0_0_0_1px_rgba(212,160,23,0.22)]"
          : "text-sand hover:bg-white/6 hover:text-cream"
      } ${grouped ? "flex-row" : "flex-col min-[840px]:flex-row"}`}
    >
      <OrethaIcon
        name={destination.icon}
        size={grouped ? 19 : 22}
        tone={active ? "gold-ink" : "sand"}
        active={active}
        glow={active}
      />
      <span>{destination.label}</span>
    </Link>
  );
}

/**
 * Medium (600–839px): navigation rail — icons with labels.
 * Expanded/large (840px+): full sidebar — labelled destinations grouped
 * into Primary and Office sections, plus the signed-in account.
 * Hidden below 600px, where the bottom tab bar is the chrome.
 */
export function SideNav({ user }: { user: SessionUser }) {
  const pathname = usePathname();
  const firstName = user.name.split(" ")[0];

  return (
    <div className="glass-bar no-scrollbar sticky top-0 z-40 hidden h-dvh min-h-0 flex-col overflow-y-auto border-r border-white/8 px-2 pb-[calc(1rem+var(--safe-bottom))] pl-[calc(0.5rem+var(--safe-left))] pt-[calc(1rem+var(--safe-top))] min-[600px]:flex min-[840px]:px-4 min-[840px]:pl-[calc(1rem+var(--safe-left))]">
      <Link
        href="/hub"
        aria-label="Oretha home"
        className="flex min-h-11 items-center justify-center gap-3 rounded-[14px] px-2 min-[840px]:justify-start"
      >
        <OrethaMark size={40} />
        <span className="hidden min-[840px]:block">
          <span className="block font-display text-[17px] font-bold leading-tight text-cream">
            Oretha AI
          </span>
          <span className="block text-[11.5px] leading-tight text-sand">
            Your work. Your art. Your AI.
          </span>
        </span>
      </Link>

      <nav aria-label="Primary" className="adaptive-nav mt-6">
        <ul className="flex flex-col gap-1.5">
          {PRIMARY_DESTINATIONS.map((destination) => (
            <li key={destination.href}>
              <NavLink destination={destination} pathname={pathname} />
            </li>
          ))}
        </ul>
      </nav>

      <nav aria-label="Office" className="adaptive-nav mt-7 hidden min-[840px]:block">
        <h2 className="px-3 text-[11px] font-bold uppercase tracking-[0.16em] text-sand">
          Office
        </h2>
        <ul className="mt-2 flex flex-col gap-1">
          {OFFICE_DESTINATIONS.map((destination) => (
            <li key={destination.href}>
              <NavLink destination={destination} pathname={pathname} grouped />
            </li>
          ))}
        </ul>
      </nav>

      <Link
        href="/profile"
        aria-label={`Account: ${user.name}`}
        className="mt-auto flex min-h-11 items-center justify-center gap-3 rounded-[14px] px-2 py-2 text-sand motion-safe:transition-colors hover:bg-white/6 hover:text-cream min-[840px]:justify-start min-[840px]:px-3"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-gold to-violet font-display text-[15px] font-bold text-[#0a0a0b]">
          {user.avatarSeed || firstName.charAt(0).toUpperCase() || "O"}
        </span>
        <span className="hidden min-w-0 min-[840px]:block">
          <span className="block truncate text-[13.5px] font-semibold text-cream">
            {user.name}
          </span>
          <span className="block truncate text-[11.5px] capitalize text-sand">
            {user.plan} plan
          </span>
        </span>
      </Link>
    </div>
  );
}
