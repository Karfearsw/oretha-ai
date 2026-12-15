import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk, JetBrains_Mono } from "next/font/google";
import { IOS_SPLASH_DEVICES, splashFile, splashFileLandscape, splashMedia } from "@/lib/iosDevices";
import { GLASS_INIT_SCRIPT } from "@/lib/glass";
import { ServiceWorkerRegister } from "@/components/pwa/ServiceWorkerRegister";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Oretha AI",
  description:
    "Uncensored Black-powered AI for your work, art, and hustle. Agents, KEVO virtual office, workflows, and media lab — in your pocket.",
  applicationName: "Oretha AI",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Oretha",
  },
  icons: {
    icon: [
      { url: "/icons/icon-32.png?v=2", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png?v=2", sizes: "192x192", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png?v=2",
    // iOS PWA launch screens: one exact-match link per device/orientation
    // (iOS shows a startup image ONLY when the media query matches exactly).
    other: IOS_SPLASH_DEVICES.flatMap((d) => [
      {
        rel: "apple-touch-startup-image",
        media: splashMedia(d, "portrait"),
        url: `/splash/${splashFile(d)}?v=2`,
      },
      {
        rel: "apple-touch-startup-image",
        media: splashMedia(d, "landscape"),
        url: `/splash/${splashFileLandscape(d)}?v=2`,
      },
    ]),
  },
};

export const viewport: Viewport = {
  // theme-color follows the OS scheme so the letterbox / splash strip
  // matches the app canvas in both themes (dark #0a0a0b, light #f4eee0).
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4eee0" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0b" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${spaceGrotesk.variable} ${jetbrains.variable}`}
    >
      <body>
        {/* Appearance theme (System/Light/Dark) + liquid-glass
            preference, applied before first paint so a user who picked
            Light or turned glass off never sees a flash of the wrong
            look. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: GLASS_INIT_SCRIPT }} />
        {/* Drifting gradient field behind all app content — the frost
            has to have something to show through. Shell wrappers are
            transparent + positioned, so they paint above this layer;
            hidden entirely when glass is off (body.no-glass). */}
        <div aria-hidden="true" className="glass-field">
          <i />
          <i />
          <i />
          <i />
        </div>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
