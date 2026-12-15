import type { MetadataRoute } from "next";

/**
 * Web app manifest — installability (Chrome/Android/desktop) and
 * Microsoft Store packaging via PWABuilder both read this.
 *
 * Honest-copy note: this makes Oretha an installable web app today.
 * The native Windows desktop app is a separate, later build and is
 * still "Coming soon" on the landing page — do not blur the two.
 *
 * Screenshots are intentionally omitted: none exist yet and we do
 * not fabricate them. Owner step — capture real desktop screenshots
 * (1366×768 or larger) and add a `screenshots` array here; see
 * docs/microsoft-store-pwa.md.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    // Stable identity so browsers/Store treat updates as the same app
    // even if start_url changes later.
    id: "/hub",
    name: "Oretha AI — Uncensored Black-powered AI",
    short_name: "Oretha",
    description:
      "Uncensored Black-powered AI OS for work and creation. Chats, agents, KEVO virtual office, workflows, and a media lab in your pocket.",
    lang: "en",
    dir: "ltr",
    start_url: "/hub",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    // "any" (was "portrait"): phones still open portrait, but tablets,
    // foldables, and desktop/Store windows are no longer locked.
    orientation: "any",
    background_color: "#0a0a0c",
    theme_color: "#0a0a0c",
    categories: ["productivity", "utilities", "business"],
    icons: [
      {
        src: "/icons/icon-192.png?v=2",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png?v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/oretha-icon-192.png?v=2",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/oretha-icon-512.png?v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Prompt Forge",
        short_name: "Forge",
        description: "Score and strengthen a prompt — free, no account needed.",
        url: "/forge",
        icons: [
          { src: "/icons/icon-192.png?v=2", sizes: "192x192", type: "image/png" },
        ],
      },
      {
        name: "Muse Dashboard",
        short_name: "Dashboard",
        description: "Your day at a glance — free starter, full version in your account.",
        url: "/muse-dashboard",
        icons: [
          { src: "/icons/icon-192.png?v=2", sizes: "192x192", type: "image/png" },
        ],
      },
    ],
  };
}
