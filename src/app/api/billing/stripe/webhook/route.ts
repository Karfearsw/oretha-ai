import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import {
  activateEntitlement,
  downgradeEntitlement,
} from "@/lib/billing";
import { normalizePlan, stripePriceId, type PlanId } from "@/lib/plans";
import { verifyStripeSignature } from "@/lib/stripeBilling";

/* POST /api/billing/stripe/webhook — signature-verified, idempotent.
 * This is the ONLY path that grants paid entitlement from Stripe.
 * Raw body is required for signature verification. */
export async function POST(req: Request) {
  const secret = (process.env.STRIPE_WEBHOOK_SECRET ?? "").trim();
  if (!secret) {
    return NextResponse.json({ error: "webhook_not_configured" }, { status: 503 });
  }
  const raw = await req.text();
  const signature = req.headers.get("stripe-signature");
  if (!verifyStripeSignature(raw, signature, secret)) {
    return NextResponse.json({ error: "bad_signature" }, { status: 400 });
  }

  let event: {
    id?: string;
    type?: string;
    data?: { object?: Record<string, unknown> };
  };
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }
  if (!event.id || !event.type) {
    return NextResponse.json({ error: "bad_event" }, { status: 400 });
  }

  const existing = await prisma.billingEvent.findUnique({
    where: { provider_eventId: { provider: "stripe", eventId: event.id } },
    select: { status: true },
  });
  if (existing && existing.status !== "failed") {
    return NextResponse.json({ ok: true, duplicate: true });
  }
  const payloadHash = createHash("sha256").update(raw).digest("hex");
  await prisma.billingEvent.upsert({
    where: { provider_eventId: { provider: "stripe", eventId: event.id } },
    create: {
      provider: "stripe",
      eventId: event.id,
      type: event.type,
      status: "received",
      payloadHash,
    },
    update: { status: "received", payloadHash },
  });

  try {
    const handled = await handleEvent(event.type, event.data?.object ?? {});
    await prisma.billingEvent.updateMany({
      where: { provider: "stripe", eventId: event.id },
      data: { status: handled ? "processed" : "ignored" },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[billing] stripe webhook failed:", err);
    await prisma.billingEvent
      .updateMany({
        where: { provider: "stripe", eventId: event.id },
        data: { status: "failed" },
      })
      .catch(() => null);
    return NextResponse.json({ error: "handler_failed" }, { status: 500 });
  }
}

function str(v: unknown): string | null {
  return typeof v === "string" && v ? v : null;
}

function unixDate(v: unknown): Date | null {
  return typeof v === "number" && v > 0 ? new Date(v * 1000) : null;
}

function planFromPrice(priceId: string | null): PlanId | null {
  if (!priceId) return null;
  if (priceId === stripePriceId("pro")) return "pro";
  if (priceId === stripePriceId("team")) return "team";
  return null;
}

async function userIdFor(obj: Record<string, unknown>): Promise<string | null> {
  const metadata = obj.metadata as Record<string, unknown> | undefined;
  const fromMeta = str(metadata?.userId) ?? str(obj.client_reference_id);
  if (fromMeta) return fromMeta;
  const customerId = str(obj.customer);
  const subscriptionId = str(obj.subscription) ?? str(obj.id);
  const sub = await prisma.billingSubscription.findFirst({
    where: {
      OR: [
        ...(customerId ? [{ stripeCustomerId: customerId }] : []),
        ...(subscriptionId ? [{ stripeSubscriptionId: subscriptionId }] : []),
      ],
    },
    select: { userId: true },
  });
  return sub?.userId ?? null;
}

async function handleEvent(
  type: string,
  obj: Record<string, unknown>,
): Promise<boolean> {
  switch (type) {
    case "checkout.session.completed": {
      const userId = await userIdFor(obj);
      if (!userId) return false;
      const metadata = obj.metadata as Record<string, unknown> | undefined;
      const plan = normalizePlan(str(metadata?.plan) ?? "pro");
      await activateEntitlement({
        userId,
        plan,
        provider: "stripe",
        status: "active",
        stripeCustomerId: str(obj.customer),
        stripeSubscriptionId: str(obj.subscription),
        // Guard rail until the subscription event lands with the
        // real period end.
        currentPeriodEnd: new Date(Date.now() + 32 * 24 * 60 * 60 * 1000),
      });
      return true;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated": {
      const userId = await userIdFor(obj);
      if (!userId) return false;
      const status = str(obj.status) ?? "incomplete";
      const items = (obj.items as { data?: Record<string, unknown>[] } | undefined)
        ?.data;
      const firstItem = items?.[0];
      const price = firstItem?.price as Record<string, unknown> | undefined;
      const priceId = str(price?.id);
      const metadata = obj.metadata as Record<string, unknown> | undefined;
      const plan =
        planFromPrice(priceId) ?? normalizePlan(str(metadata?.plan) ?? "pro");
      const periodStart =
        unixDate(obj.current_period_start) ??
        unixDate(firstItem?.current_period_start);
      const periodEnd =
        unixDate(obj.current_period_end) ??
        unixDate(firstItem?.current_period_end);
      if (status === "canceled" || status === "unpaid") {
        await downgradeEntitlement(userId, status);
        return true;
      }
      await activateEntitlement({
        userId,
        plan,
        provider: "stripe",
        status,
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
        stripeCustomerId: str(obj.customer),
        stripeSubscriptionId: str(obj.id),
        stripePriceId: priceId,
        cancelAtPeriodEnd: obj.cancel_at_period_end === true,
      });
      return true;
    }
    case "customer.subscription.deleted": {
      const userId = await userIdFor(obj);
      if (!userId) return false;
      await downgradeEntitlement(userId, "canceled");
      return true;
    }
    case "invoice.paid": {
      const userId = await userIdFor(obj);
      if (!userId) return false;
      const lines = (obj.lines as { data?: Record<string, unknown>[] } | undefined)
        ?.data;
      const period = lines?.[0]?.period as Record<string, unknown> | undefined;
      await prisma.billingSubscription.updateMany({
        where: { userId },
        data: {
          status: "active",
          ...(unixDate(period?.end)
            ? { currentPeriodEnd: unixDate(period?.end) }
            : {}),
        },
      });
      return true;
    }
    case "invoice.payment_failed": {
      const userId = await userIdFor(obj);
      if (!userId) return false;
      // past_due keeps access during Stripe's retry grace window.
      await prisma.billingSubscription.updateMany({
        where: { userId },
        data: { status: "past_due" },
      });
      return true;
    }
    default:
      return false;
  }
}
