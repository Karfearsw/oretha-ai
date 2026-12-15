import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { cryptoPaymentsEnabled } from "@/lib/billing";
import { normalizePlan } from "@/lib/plans";
import { CryptoDisabledError, createCryptoInvoice } from "@/lib/cryptoBilling";

/* POST /api/billing/crypto/invoice { plan } — create a crypto invoice.
 * Flag-gated off by default; price comes from env, never the client. */
export async function POST(req: Request) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  if (!cryptoPaymentsEnabled()) {
    const err = new CryptoDisabledError();
    return NextResponse.json(
      { error: err.code, message: err.message },
      { status: 503 },
    );
  }

  const body = (await req.json().catch(() => null)) as { plan?: string } | null;
  const plan = normalizePlan(body?.plan ?? "pro");
  if (plan === "free") {
    return NextResponse.json({ error: "bad_plan" }, { status: 400 });
  }
  const amountUsdCents = Number(
    plan === "team"
      ? process.env.CRYPTO_TEAM_PRICE_USD_CENTS
      : process.env.CRYPTO_PRO_PRICE_USD_CENTS,
  );
  if (!Number.isFinite(amountUsdCents) || amountUsdCents <= 0) {
    return NextResponse.json(
      {
        error: "price_not_configured",
        message: "Crypto pricing is not set yet.",
      },
      { status: 503 },
    );
  }

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || new URL(req.url).origin;
  const invoice = await prisma.cryptoInvoice.create({
    data: { userId: session.id, plan, amountUsdCents: Math.round(amountUsdCents) },
    select: { id: true },
  });
  try {
    const draft = await createCryptoInvoice({
      invoiceId: invoice.id,
      userId: session.id,
      plan,
      amountUsdCents: Math.round(amountUsdCents),
      appUrl,
    });
    await prisma.cryptoInvoice.update({
      where: { id: invoice.id },
      data: {
        processor: draft.processor,
        processorInvoiceId: draft.processorInvoiceId,
        checkoutUrl: draft.checkoutUrl,
        expiresAt: draft.expiresAt,
      },
    });
    return NextResponse.json({
      invoiceId: invoice.id,
      checkoutUrl: draft.checkoutUrl,
      expiresAt: draft.expiresAt,
    });
  } catch (err) {
    await prisma.cryptoInvoice
      .update({ where: { id: invoice.id }, data: { status: "failed" } })
      .catch(() => null);
    if (err instanceof CryptoDisabledError) {
      return NextResponse.json(
        { error: err.code, message: err.message },
        { status: 503 },
      );
    }
    console.error("[billing] crypto invoice failed:", err);
    return NextResponse.json(
      { error: "invoice_failed", message: "Crypto checkout could not start." },
      { status: 502 },
    );
  }
}
