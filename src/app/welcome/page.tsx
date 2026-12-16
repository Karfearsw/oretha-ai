import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Bot,
  Fingerprint,
  Globe,
  LayoutDashboard,
  Monitor,
  Radar,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { OrethaMark } from "@/components/ui/OrethaMark";
import { ConnectorIcon } from "@/components/connectors/ConnectorIcon";
import { CONNECTOR_CATALOG } from "@/lib/connectorCatalog";
import { FreeTools } from "./FreeTools";

export const metadata: Metadata = {
  title: "Oretha AI — Your work. Your art. Your AI.",
  description:
    "Oretha is launching for the web browser, with a Windows desktop app on the way. Uncensored, Black-powered AI with agents, a virtual office, and a media lab. Free tools, no account needed.",
};

/**
 * Launch landing page (logged-out). Announces Oretha on the web browser
 * with the Windows desktop app on the way, leads with the free tools,
 * then shows what an account unlocks.
 *
 * Honesty rules baked into the copy:
 * - The Windows app does not exist yet — its CTA is a plain "Coming
 *   soon" state, never a download link. The installable web app (PWA
 *   manifest) is the honest desktop path today.
 * - Passkey sign-in, the Melegueta red team, and the full in-account
 *   Muse Dashboard are rolling out to accounts — labelled as such,
 *   never claimed as live.
 * - Melegueta is internal security testing that hardens Oretha itself.
 *   It is never marketed as a tool to point at other people's systems.
 *
 * Layout: one destinations model at every width; content capped at
 * 1200px so nothing stretches sloppy on wide monitors; card grids
 * reflow phone → tablet → desktop; glass blur on chrome only (top
 * bar, future panel), cards are tint + border.
 */

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 text-[11px] font-semibold text-gold">
      {children}
    </span>
  );
}

const ACCOUNT_FEATURES = [
  {
    icon: LayoutDashboard,
    name: "Full Muse Dashboard",
    badge: "Rolling out",
    body: "The free prompt builds your dashboard in your own Muse. Inside your account, the real dashboard comes home to Oretha — pillars, today at a glance, scored routine, leads, and desks, saved and synced.",
  },
  {
    icon: Bot,
    name: "Agents, office & media lab",
    badge: null,
    body: "Your crew, your office, your studio. Agents that work, workflows that run, and a media lab for your art — all under one account, on every screen.",
  },
  {
    icon: Fingerprint,
    name: "Passkey sign-in",
    badge: "Rolling out",
    body: "Sign in with Face ID or your fingerprint. No password to type, forget, or steal — your devices stay locked to you, so there's nothing for a hacker to phish.",
  },
  {
    icon: Radar,
    name: "Melegueta red team",
    badge: "Rolling out",
    body: "Our internal security team, built in. Melegueta constantly tests Oretha itself — hunting weak spots before anyone else finds them, so your account and your data stay hard to hack.",
  },
] as const;

/* Signed-out preview of the Connections hub: real brand marks from the
 * same catalog the signed-in surface renders, so what people see here
 * is what they get inside. Count comes from the catalog itself. */
const CONNECTOR_PREVIEW_IDS = [
  "gmail",
  "gcalendar",
  "drive",
  "youtube",
  "github",
  "slack",
  "notion",
  "stripe",
  "shopify",
  "discord",
  "zoom",
  "zapier",
] as const;

const FUTURE_POINTS = [
  {
    icon: Sparkles,
    title: "Newest models, as they land",
    body: "When a sharper model drops, Oretha moves to it. You never have to go shopping for the next big thing.",
  },
  {
    icon: RefreshCw,
    title: "Self-improving, self-upgrading",
    body: "Agents, tools, and workflows that keep getting better in the background — the Oretha you sign up for today is the floor, not the ceiling.",
  },
  {
    icon: ShieldCheck,
    title: "Security that tests itself",
    body: "Passkeys on your devices and a red team probing our own walls. Built secure, kept secure, on purpose.",
  },
] as const;

export default async function WelcomePage() {
  const user = await getSessionUser();
  if (user) {
    redirect("/hub");
  }

  return (
    <div className="relative flex min-h-dvh flex-col">
      {/* Top bar — glass chrome, sticky. */}
      <header className="glass-bar sticky top-0 z-40 border-b border-cream/10 pad-safe-top">
        <div className="mx-auto flex h-16 w-full max-w-[1200px] items-center justify-between gap-3 px-5 sm:px-8">
          <Link
            href="/welcome"
            className="flex min-h-11 items-center gap-2.5"
            aria-label="Oretha AI home"
          >
            <OrethaMark
              size={34}
              className="rounded-full border border-gold/70 object-cover"
            />
            <span className="font-display text-[17px] font-bold text-cream">
              Oretha AI
            </span>
          </Link>
          <nav aria-label="Landing" className="flex items-center gap-1 sm:gap-2">
            <a
              href="#free-tools"
              className="hidden min-h-11 items-center rounded-full px-3 text-[14px] font-medium text-sand transition hover:text-cream sm:flex"
            >
              Free tools
            </a>
            <a
              href="#account"
              className="hidden min-h-11 items-center rounded-full px-3 text-[14px] font-medium text-sand transition hover:text-cream md:flex"
            >
              Inside your account
            </a>
            <Link
              href="/pricing"
              className="flex min-h-11 items-center rounded-full px-3 text-[14px] font-medium text-sand transition hover:text-cream"
            >
              Pricing
            </Link>
            <Link
              href="/signin"
              className="flex min-h-11 items-center rounded-full px-3 text-[14px] font-semibold text-cream transition hover:text-gold"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="flex min-h-11 items-center rounded-full bg-gradient-to-r from-gold to-violet px-4 font-display text-[14px] font-semibold text-canvas transition active:scale-[0.98]"
            >
              Create account
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex flex-1 flex-col">
        {/* Launch hero */}
        <section className="mx-auto flex w-full max-w-[1200px] flex-col items-center px-5 pb-16 pt-12 text-center sm:px-8 sm:pt-16 lg:pt-20">
          <p className="glass inline-flex items-center gap-2 rounded-full border border-gold/30 px-3.5 py-1.5 text-[12.5px] font-semibold text-cream">
            <span aria-hidden className="anim-pulse-dot h-2 w-2 rounded-full bg-gold" />
            Now live on the web · Windows app coming soon
          </p>

          <div className="relative mt-10">
            <div
              aria-hidden
              className="absolute -inset-3 rounded-[50%] opacity-40 blur-xl"
              style={{
                background:
                  "radial-gradient(ellipse, rgba(212,160,23,0.5), rgba(124,92,255,0.3) 70%, transparent)",
              }}
            />
            <span className="relative block lg:hidden">
              <OrethaMark
                width={168}
                height={210}
                priority
                className="rounded-[50%] border-2 border-gold/80 object-cover shadow-[0_0_0_5px_rgba(212,160,23,0.14)]"
              />
            </span>
            <span className="relative hidden lg:block">
              <OrethaMark
                width={220}
                height={275}
                priority
                className="rounded-[50%] border-2 border-gold/80 object-cover shadow-[0_0_0_5px_rgba(212,160,23,0.14)]"
              />
            </span>
          </div>

          <h1 className="mt-10 font-display text-[34px] font-bold leading-[1.05] text-cream sm:text-5xl lg:text-6xl">
            Your work. Your art.{" "}
            <span className="bg-gradient-to-r from-gold to-violet bg-clip-text text-transparent">
              Your AI.
            </span>
          </h1>
          <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-sand sm:text-lg">
            Uncensored, Black-powered AI with agents, a virtual office, and a
            media lab — in your pocket, in your browser, and soon on your
            desktop.
          </p>

          <div className="mt-9 flex w-full max-w-xl flex-col items-stretch justify-center gap-3 sm:w-auto sm:max-w-none sm:flex-row sm:items-center">
            <Link
              href="/signup"
              className="flex h-13 items-center justify-center gap-2 rounded-[16px] bg-gradient-to-r from-gold to-violet px-7 font-display text-[16px] font-semibold text-canvas transition active:scale-[0.98]"
            >
              <Globe aria-hidden className="h-5 w-5" strokeWidth={2.2} />
              Use Oretha in your browser
            </Link>
            {/* Honest coming-soon state: the Windows app is planned, not
                shipped. This is not a link and downloads nothing. */}
            <div
              aria-disabled="true"
              className="flex h-13 items-center justify-center gap-2 rounded-[16px] border border-cream/12 bg-elevated/70 px-7 font-display text-[16px] font-semibold text-sand"
            >
              <Monitor aria-hidden className="h-5 w-5" strokeWidth={2} />
              Download for Windows
              <Badge>Coming soon</Badge>
            </div>
          </div>

          <p className="mt-4 max-w-xl text-[13px] leading-relaxed text-sand">
            Free to start — no download needed. Want Oretha on your desktop
            today? Install the web app from your browser menu and it opens
            like an app, no store required. The Windows app is in the works.
          </p>
          <Link
            href="/signin"
            className="mt-2 flex min-h-11 items-center text-[14px] font-semibold text-cream transition hover:text-gold"
          >
            I already have an account →
          </Link>
        </section>

        {/* Free tools */}
        <FreeTools />

        {/* Inside your account */}
        <section
          id="account"
          aria-label="Inside your account"
          className="mx-auto w-full max-w-[1200px] scroll-mt-24 px-5 py-14 sm:px-8 sm:py-20"
        >
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">
            Inside your account
          </p>
          <h2 className="mt-3 font-display text-2xl font-bold leading-tight text-cream sm:text-3xl lg:text-4xl">
            Create an account. Go deeper.
          </h2>
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-sand sm:text-base">
            The free tools are the front door. Your account is the whole
            house — your dashboard, your agents, your office, and security
            built to keep it all yours.
          </p>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ACCOUNT_FEATURES.map((feature) => (
              <article
                key={feature.name}
                className="rounded-[20px] border border-cream/12 bg-elevated/70 p-5 shadow-[0_12px_34px_rgba(0,0,0,0.35)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-violet/15 text-violet">
                    <feature.icon
                      aria-hidden
                      className="h-5 w-5"
                      strokeWidth={2}
                    />
                  </span>
                  {feature.badge ? <Badge>{feature.badge}</Badge> : null}
                </div>
                <h3 className="mt-4 font-display text-[17px] font-semibold text-cream">
                  {feature.name}
                </h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-sand">
                  {feature.body}
                </p>
              </article>
            ))}
          </div>

          {/* Connections preview — connectors + MCP + wizard, signed out */}
          <article className="mt-4 rounded-[20px] border border-gold/25 bg-elevated/70 p-5 shadow-[0_12px_34px_rgba(0,0,0,0.35)] sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h3 className="font-display text-[19px] font-semibold text-cream">
                Connect your tools
              </h3>
              <Badge>Rolling out</Badge>
            </div>
            <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-sand">
              Inside your account, one Connections area holds{" "}
              {CONNECTOR_CATALOG.length} connector profiles — Gmail, Calendar,
              GitHub, Slack, Stripe, Shopify and more — plus MCP tool servers
              and the programs they feed. A guided{" "}
              <strong className="text-cream">Connect something</strong> wizard
              walks you through each one: pick a goal, check the permission,
              connect, test. Some providers are still Coming soon while their
              app reviews finish — Oretha labels those honestly, never as
              connected.
            </p>
            <div
              className="mt-4 flex flex-wrap gap-2"
              aria-label="Connector logos preview"
            >
              {CONNECTOR_PREVIEW_IDS.map((id) => {
                const entry = CONNECTOR_CATALOG.find((row) => row.id === id);
                if (!entry) return null;
                return (
                  <span key={id} className="flex flex-col items-center gap-1">
                    <ConnectorIcon
                      id={entry.id}
                      name={entry.name}
                      brandColor={entry.brandColor}
                      size={48}
                    />
                    <span className="max-w-14 truncate text-[10.5px] font-medium text-sand">
                      {entry.name}
                    </span>
                  </span>
                );
              })}
              <span className="flex items-center px-1 text-[12.5px] font-semibold text-sand">
                + {CONNECTOR_CATALOG.length - CONNECTOR_PREVIEW_IDS.length} more
              </span>
            </div>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href="/signup"
                className="flex h-12 items-center justify-center rounded-[16px] bg-gradient-to-r from-gold to-violet px-6 font-display text-[15px] font-semibold text-canvas transition active:scale-[0.98]"
              >
                Create an account to connect
              </Link>
              <Link
                href="/signin"
                className="flex h-12 items-center justify-center rounded-[16px] border border-cream/12 px-6 font-display text-[15px] font-semibold text-cream transition active:scale-[0.98]"
              >
                Sign in to your Connections
              </Link>
            </div>
          </article>

          <div className="mt-9 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
            <Link
              href="/signup"
              className="flex h-13 items-center justify-center rounded-[16px] bg-gradient-to-r from-gold to-violet px-7 font-display text-[16px] font-semibold text-canvas transition active:scale-[0.98]"
            >
              Create your account
            </Link>
            <a
              href="#free-tools"
              className="flex h-13 items-center justify-center rounded-[16px] border border-cream/12 px-7 font-display text-[16px] font-semibold text-cream transition active:scale-[0.98]"
            >
              Try the free tools first
            </a>
          </div>
        </section>

        {/* Self-improving future */}
        <section
          id="future"
          aria-label="Built to stay current"
          className="mx-auto w-full max-w-[1200px] scroll-mt-24 px-5 py-14 sm:px-8 sm:py-20"
        >
          <div className="glass rounded-[28px] border border-cream/12 p-6 sm:p-10">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">
              The future, kept current
            </p>
            <h2 className="mt-3 font-display text-2xl font-bold leading-tight text-cream sm:text-3xl lg:text-4xl">
              Built to stay current.
            </h2>
            <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-sand sm:text-base">
              Oretha is self-improving and self-upgrading by design. As new
              models and new technology land, Oretha moves with them — so the
              AI you sign up for today keeps getting sharper, faster, and
              more capable.
            </p>
            <div className="mt-8 grid gap-6 sm:grid-cols-3">
              {FUTURE_POINTS.map((point) => (
                <div key={point.title}>
                  <span className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-gold/10 text-gold">
                    <point.icon
                      aria-hidden
                      className="h-5 w-5"
                      strokeWidth={2}
                    />
                  </span>
                  <h3 className="mt-3.5 font-display text-[16px] font-semibold text-cream">
                    {point.title}
                  </h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-sand">
                    {point.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="mx-auto flex w-full max-w-[1200px] flex-col items-center px-5 pb-16 pt-4 text-center sm:px-8 sm:pb-20">
          <OrethaMark
            size={64}
            className="rounded-full border border-gold/70 object-cover"
          />
          <h2 className="mt-6 font-display text-2xl font-bold leading-tight text-cream sm:text-3xl">
            Your work. Your art.{" "}
            <span className="bg-gradient-to-r from-gold to-violet bg-clip-text text-transparent">
              Your AI.
            </span>
          </h2>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-sand">
            Start in your browser today. The Windows app, passkeys, and the
            Melegueta red team are rolling out to accounts next.
          </p>
          <div className="mt-7 flex w-full max-w-xl flex-col items-stretch justify-center gap-3 sm:w-auto sm:max-w-none sm:flex-row sm:items-center">
            <Link
              href="/signup"
              className="flex h-13 items-center justify-center rounded-[16px] bg-gradient-to-r from-gold to-violet px-7 font-display text-[16px] font-semibold text-canvas transition active:scale-[0.98]"
            >
              Create account
            </Link>
            <a
              href="#free-tools"
              className="flex h-13 items-center justify-center rounded-[16px] border border-cream/12 px-7 font-display text-[16px] font-semibold text-cream transition active:scale-[0.98]"
            >
              Use the free tools
            </a>
          </div>
        </section>
      </main>

      <footer className="border-t border-cream/10">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col items-center gap-4 px-5 py-8 text-center sm:flex-row sm:justify-between sm:px-8 sm:text-left">
          <p className="text-[13px] text-sand">
            <span className="font-display font-semibold text-cream">
              Oretha AI
            </span>{" "}
            — your data stays yours. Never sold, never used to train third
            parties.
          </p>
          <nav
            aria-label="Footer"
            className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1"
          >
            <Link
              href="/forge"
              className="flex min-h-11 items-center text-[13.5px] font-medium text-sand transition hover:text-cream"
            >
              Prompt Forge
            </Link>
            <Link
              href="/muse-dashboard"
              className="flex min-h-11 items-center text-[13.5px] font-medium text-sand transition hover:text-cream"
            >
              Muse Dashboard
            </Link>
            <Link
              href="/koloqua"
              className="flex min-h-11 items-center text-[13.5px] font-medium text-sand transition hover:text-cream"
            >
              Koloqua
            </Link>
            <Link
              href="/pricing"
              className="flex min-h-11 items-center rounded-full px-3 text-[14px] font-medium text-sand transition hover:text-cream"
            >
              Pricing
            </Link>
            <Link
              href="/signin"
              className="flex min-h-11 items-center text-[13.5px] font-medium text-sand transition hover:text-cream"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="flex min-h-11 items-center text-[13.5px] font-medium text-sand transition hover:text-cream"
            >
              Create account
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
