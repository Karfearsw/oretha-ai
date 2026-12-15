import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { normalizePlan } from "@/lib/plans";
import {
  BillingDisabledError,
  createCheckoutSession,
  createStripeCustomer,
} from "@/lib/stripeBilling";

/* POST /api/billing/checkout { plan } — Stripe Checkout for Pro.
 * Flag-gated: with BILLING_ENABLED off this returns 503 before any
 * Stripe call, so no charge is possible. Entitlement is granted by
 * the webhook, never by the success redirect. */
export async function POST(req: Request) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { plan?: string } | null;
  const plan = normalizePlan(body?.plan ?? "pro");
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || new URL(req.url).origin;

  try {
    const existing = await prisma.billingSubscription.findUnique({
      where: { userId: session.id },
      select: { stripeCustomerId: true },
    });
    let customerId = existing?.stripeCustomerId ?? null;
    if (!customerId) {
      customerId = await createStripeCustomer({
        userId: session.id,
        email: session.email,
        name: session.name,
      });
      await prisma.billingSubscription.upsert({
        where: { userId: session.id },
        create: {
          userId: session.id,
          plan: "free",
          status: "incomplete",
          provider: "stripe",
          stripeCustomerId: customerId,
        },
        update: { stripeCustomerId: customerId },
      });
    }
    const checkout = await createCheckoutSession({
      userId: session.id,
      plan,
      customerId,
      appUrl,
    });
    return NextResponse.json({ url: checkout.url });
  } catch (err) {
    if (err instanceof BillingDisabledError) {
      return NextResponse.json(
        { error: err.code, message: err.message },
        { status: 503 },
      );
    }
    console.error("[billing] checkout failed:", err);
    return NextResponse.json(
      { error: "checkout_failed", message: "Checkout could not start. Try again later." },
      { status: 502 },
    );
  }
}
