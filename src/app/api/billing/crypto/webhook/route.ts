import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { activateEntitlement } from "@/lib/billing";
import { normalizePlan } from "@/lib/plans";
import {
  parseCryptoConfirmation,
  verifyCryptoWebhook,
} from "@/lib/cryptoBilling";

/* POST /api/billing/crypto/webhook — processor confirmation.
 * HMAC-verified, idempotent; records accounting fields (tx hash,
 * crypto amount, USD value at receipt) and activates entitlement
 * for CRYPTO_PLAN_PERIOD_DAYS (default 30). */
export async function POST(req: Request) {
  const secret = (process.env.CRYPTO_WEBHOOK_SECRET ?? "").trim();
  if (!secret) {
    return NextResponse.json({ error: "webhook_not_configured" }, { status: 503 });
  }
  const raw = await req.text();
  const signature =
    req.headers.get("x-crypto-signature") ?? req.headers.get("x-signature");
  if (!verifyCryptoWebhook(raw, signature, secret)) {
    return NextResponse.json({ error: "bad_signature" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }
  const confirmation = parseCryptoConfirmation(body);
  if (!confirmation) {
    return NextResponse.json({ error: "bad_payload" }, { status: 400 });
  }

  const invoice = await prisma.cryptoInvoice.findUnique({
    where: { processorInvoiceId: confirmation.processorInvoiceId },
  });
  if (!invoice) {
    return NextResponse.json({ error: "unknown_invoice" }, { status: 404 });
  }
  if (invoice.status === "paid") {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  const eventId = `crypto:${confirmation.processorInvoiceId}`;
  const payloadHash = createHash("sha256").update(raw).digest("hex");
  await prisma.billingEvent.upsert({
    where: { provider_eventId: { provider: "crypto", eventId } },
    create: {
      provider: "crypto",
      eventId,
      type: "invoice.paid",
      status: "processed",
      payloadHash,
    },
    update: { status: "processed", payloadHash },
  });

  const periodDays = Number(process.env.CRYPTO_PLAN_PERIOD_DAYS) || 30;
  const paidAt = new Date();
  await prisma.cryptoInvoice.update({
    where: { id: invoice.id },
    data: {
      status: "paid",
      txHash: confirmation.txHash,
      cryptoCurrency: confirmation.cryptoCurrency,
      cryptoAmount: confirmation.cryptoAmount,
      usdValueCents: confirmation.usdValueCents ?? invoice.amountUsdCents,
      paidAt,
    },
  });
  await activateEntitlement({
    userId: invoice.userId,
    plan: normalizePlan(invoice.plan),
    provider: "crypto",
    status: "active",
    cryptoProcessor: invoice.processor,
    currentPeriodStart: paidAt,
    currentPeriodEnd: new Date(
      paidAt.getTime() + periodDays * 24 * 60 * 60 * 1000,
    ),
  });
  return NextResponse.json({ ok: true });
}
