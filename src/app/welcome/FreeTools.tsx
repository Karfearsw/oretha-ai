import Link from "next/link";
import { Activity, Hammer, LayoutDashboard, Mic } from "lucide-react";

/**
 * Free tools section on the launch landing page. Prompt Forge and Muse
 * Dashboard are public — no account needed. Today's Pulse lives inside
 * the account, so logged-out visitors reach it via sign-in.
 *
 * Cards are tint + border (no backdrop blur): the landing page carries
 * many cards, and blur on every one is the rendering trap the glass
 * system warns about. Blur stays on the chrome (top bar, hero panel).
 */
const TOOLS = [
  {
    href: "/forge",
    icon: Hammer,
    name: "Prompt Forge",
    body: "Score a rough ask on the 4-part brief, then forge it into a clean prompt, a task, or a BMAD build.",
    cta: "Try it free",
  },
  {
    href: "/muse-dashboard",
    icon: LayoutDashboard,
    name: "Muse Dashboard",
    body: "Copy one prompt into your own Muse and it builds your personal dashboard — pillars, today at a glance, scored routine, leads, desks.",
    cta: "Try it free",
  },
  {
    href: "/koloqua",
    icon: Mic,
    name: "Koloqua",
    body: "Free voice dictation that formats as you talk — spoken commands, fillers dropped, your names spelled your way.",
    cta: "Try it free",
  },
  {
    href: "/signin",
    icon: Activity,
    name: "Today's Pulse",
    body: "Your activity, runs, and messages at a glance — the live pulse of your office.",
    cta: "Sign in to view",
  },
] as const;

export function FreeTools() {
  return (
    <section
      id="free-tools"
      aria-label="Free tools"
      className="mx-auto w-full max-w-[1200px] scroll-mt-24 px-5 py-14 sm:px-8 sm:py-20"
    >
      <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">
        Free tools
      </p>
      <h2 className="mt-3 font-display text-2xl font-bold leading-tight text-cream sm:text-3xl lg:text-4xl">
        Start free. No account needed.
      </h2>
      <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-sand sm:text-base">
        Real tools, open to everyone — in your browser, right now. Use them
        as long as you like. When you want Oretha to remember, save, and work
        for you, create an account and go deeper.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TOOLS.map((tool) => (
          <Link
            key={tool.name}
            href={tool.href}
            className="group block rounded-[20px] border border-cream/12 bg-elevated/70 p-5 shadow-[0_12px_34px_rgba(0,0,0,0.35)] transition hover:border-gold/40 active:scale-[0.99] motion-safe:hover:-translate-y-0.5"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-gold/10 text-gold">
              <tool.icon aria-hidden className="h-5 w-5" strokeWidth={2} />
            </span>
            <span className="mt-4 block font-display text-[17px] font-semibold text-cream">
              {tool.name}
            </span>
            <span className="mt-1.5 block text-[13.5px] leading-relaxed text-sand">
              {tool.body}
            </span>
            <span className="mt-3 block text-[13px] font-semibold text-gold">
              {tool.cta} →
            </span>
          </Link>
        ))}
      </div>

      <p className="mx-auto mt-8 max-w-md text-center text-[12.5px] leading-relaxed text-sand">
        Uncensored by design. Your data stays yours — never sold, never used
        to train third parties.
      </p>
    </section>
  );
}
