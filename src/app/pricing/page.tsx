import Link from "next/link";
import { Check, Crown } from "lucide-react";
import { PLANS, priceLabel, type PlanId } from "@/lib/plans";
import { billingEnabled, cryptoPaymentsEnabled } from "@/lib/billing";
import { PricingActions } from "./PricingActions";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Pricing — Oretha AI",
  description:
    "Oretha Free rides pooled community models. Pro adds priority models, more agents and workflows.",
};

const ORDER: PlanId[] = ["free", "pro", "team"];

export default function PricingPage() {
  const billing = billingEnabled();
  const crypto = cryptoPaymentsEnabled();
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[1100px] flex-col px-5 pb-16 pt-10 sm:px-8">
      <header className="flex items-center justify-between gap-3">
        <Link
          href="/welcome"
          className="flex min-h-11 items-center font-display text-[17px] font-bold text-cream"
        >
          Oretha AI
        </Link>
        <Link
          href="/signin"
          className="flex min-h-11 items-center rounded-full px-3 text-[14px] font-semibold text-cream transition hover:text-gold"
        >
          Sign in
        </Link>
      </header>

      <section className="mx-auto mt-10 max-w-[680px] text-center">
        <h1 className="font-display text-[34px] font-bold leading-tight text-cream sm:text-[42px]">
          Start free. Upgrade when it earns it.
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-sand">
          Free chat rides a pooled set of community models — real models,
          shared daily capacity. Pro moves you to priority models with
          room to run a bigger crew.
        </p>
        {!billing && !crypto ? (
          <p className="mx-auto mt-4 inline-flex rounded-full border border-gold/30 bg-gold/10 px-3.5 py-1.5 text-[12.5px] font-semibold text-cream">
            Billing launching soon — checkout isn&apos;t open yet
          </p>
        ) : null}
      </section>

      <section className="mt-10 grid gap-4 md:grid-cols-3">
        {ORDER.map((id) => {
          const plan = PLANS[id];
          const featured = id === "pro";
          return (
            <article
              key={id}
              className={`flex flex-col rounded-[20px] border p-5 ${
                featured
                  ? "border-gold/40 bg-gradient-to-b from-gold/10 to-violet/10"
                  : "border-white/8 bg-elevated"
              }`}
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-[19px] font-bold text-cream">
                  {plan.name}
                </h2>
                {featured ? <Crown size={18} className="text-gold" /> : null}
              </div>
              <p className="mt-1 text-[13px] leading-snug text-clay">
                {plan.tagline}
              </p>
              <p className="mt-4 font-display text-[26px] font-bold text-cream">
                {priceLabel(id)}
                {id !== "free" && priceLabel(id) !== "Price TBD" ? (
                  <span className="text-[13px] font-medium text-clay"> / month</span>
                ) : null}
              </p>
              <ul className="mt-4 flex flex-1 flex-col gap-2.5">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-[13.5px] leading-snug text-sand">
                    <Check size={15} className="mt-0.5 shrink-0 text-gold" />
                    {f}
                  </li>
                ))}
              </ul>
              <div className="mt-6">
                {id === "free" ? (
                  <Link
                    href="/signup"
                    className="flex min-h-[48px] w-full items-center justify-center rounded-[14px] bg-gold px-5 font-display text-[15px] font-semibold text-canvas transition active:scale-[0.98]"
                  >
                    Start free
                  </Link>
                ) : id === "pro" ? (
                  <PricingActions billingEnabled={billing} cryptoEnabled={crypto} />
                ) : (
                  <button
                    type="button"
                    disabled
                    className="min-h-[48px] w-full rounded-[14px] border border-white/12 bg-white/5 px-5 font-display text-[15px] font-semibold text-sand"
                  >
                    Coming later
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </section>

      <section className="mx-auto mt-10 max-w-[720px] rounded-[18px] border border-white/8 bg-elevated p-5">
        <h2 className="font-display text-[16px] font-bold text-cream">
          How the free tier works, plainly
        </h2>
        <div className="mt-2 flex flex-col gap-2 text-[13.5px] leading-relaxed text-sand">
          <p>
            Oretha pools the free allowances of a few model providers
            into one chain. When one provider&apos;s daily free quota is
            used up, chat rotates to the next. On a busy day the whole
            pool can run out — you&apos;ll see a plain &ldquo;free tier
            busy&rdquo; message, never a fake answer.
          </p>
          <p>
            Bring your own API key anytime in Settings: it rides first,
            on every plan, and isn&apos;t metered by Oretha.
          </p>
        </div>
      </section>
    </main>
  );
}
