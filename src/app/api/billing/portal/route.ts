import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { BillingDisabledError, createPortalSession } from "@/lib/stripeBilling";

/* POST /api/billing/portal — Stripe Customer Portal (card, cancel,
 * invoices). Flag-gated like checkout. */
export async function POST(req: Request) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const sub = await prisma.billingSubscription.findUnique({
    where: { userId: session.id },
    select: { stripeCustomerId: true },
  });
  if (!sub?.stripeCustomerId) {
    return NextResponse.json(
      { error: "no_customer", message: "No billing account yet." },
      { status: 404 },
    );
  }
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || new URL(req.url).origin;
  try {
    const portal = await createPortalSession({
      customerId: sub.stripeCustomerId,
      appUrl,
    });
    return NextResponse.json({ url: portal.url });
  } catch (err) {
    if (err instanceof BillingDisabledError) {
      return NextResponse.json(
        { error: err.code, message: err.message },
        { status: 503 },
      );
    }
    console.error("[billing] portal failed:", err);
    return NextResponse.json({ error: "portal_failed" }, { status: 502 });
  }
}
