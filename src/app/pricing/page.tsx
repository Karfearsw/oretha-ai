import Link from "next/link";
import { billingEnabled, cryptoPaymentsEnabled } from "@/lib/billing";
import { PricingExperience } from "./PricingExperience";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Pricing — Oretha AI",
  description:
    "Oretha Pro is $12/month, Africa-first: unlimited agents, all 38 connectors, Pilot computer control, Koloqua dictation. Start free, top up with credits that never expire.",
};

export default function PricingPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[1200px] flex-col px-5 pb-16 pt-10 sm:px-8">
      <header className="flex items-center justify-between gap-3">
        <Link
          href="/welcome"
          className="flex min-h-11 items-center font-display text-[17px] font-bold text-cream"
        >
          Oretha AI
        </Link>
        <nav className="flex items-center gap-1" aria-label="Pricing">
          <Link
            href="/forge"
            className="flex min-h-11 items-center rounded-full px-3 text-[14px] font-semibold text-sand transition hover:text-cream"
          >
            Prompt Forge
          </Link>
          <Link
            href="/signin"
            className="flex min-h-11 items-center rounded-full px-3 text-[14px] font-semibold text-cream transition hover:text-gold"
          >
            Sign in
          </Link>
        </nav>
      </header>

      <PricingExperience
        billingEnabled={billingEnabled()}
        cryptoEnabled={cryptoPaymentsEnabled()}
      />
    </main>
  );
}
