import type { OrethaIconName } from "@/components/brand/OrethaIcon";

export interface Destination {
  href: string;
  label: string;
  icon: OrethaIconName;
  /** Match only this exact pathname (used for section homes). */
  exact?: boolean;
  /** Additional route prefixes that belong to this destination. */
  matchPrefixes?: string[];
}

/**
 * The one destinations model for every form factor. Compact renders it as
 * the bottom tab bar (with the centre slot reserved for quick actions),
 * medium as a navigation rail, and expanded/large as a labelled sidebar.
 * Order is identical everywhere.
 */
export const PRIMARY_DESTINATIONS: Destination[] = [
  { href: "/hub", label: "Hub", icon: "hub" },
  { href: "/chats", label: "Chats", icon: "chats" },
  {
    href: "/office",
    label: "Office",
    icon: "office",
    matchPrefixes: ["/office", "/workflows"],
  },
  { href: "/media", label: "Lab", icon: "media" },
  { href: "/profile", label: "You", icon: "profile" },
];

/** Office sub-destinations, shown as a grouped section in the sidebar. */
export const OFFICE_DESTINATIONS: Destination[] = [
  { href: "/office", label: "Home", icon: "office", exact: true },
  { href: "/office/inbox", label: "Inbox", icon: "inbox" },
  { href: "/workflows", label: "Workflows", icon: "workflows" },
  { href: "/office/directory", label: "Directory", icon: "directory" },
  { href: "/office/board", label: "Board", icon: "board" },
  { href: "/office/pulse", label: "Pulse", icon: "pulse" },
];

export function isDestinationActive(
  pathname: string,
  destination: Destination,
): boolean {
  if (destination.exact) return pathname === destination.href;
  const prefixes = destination.matchPrefixes ?? [destination.href];
  return prefixes.some((prefix) => pathname.startsWith(prefix));
}
