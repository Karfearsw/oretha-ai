/* ── Crypto payments scaffold (flag-gated, compliant by design) ─────
 * Processor-agnostic invoice flow. CRYPTO_PAYMENTS_ENABLED is off by
 * default; with the flag off no invoice can be created. The only
 * built-in processor is `mock` (test invoices, no real funds) until
 * the owner picks and credentials a real processor — recommended
 * path in docs/billing.md (BTCPay Server self-hosted for Bitcoin, or
 * NOWPayments for multi-coin/stablecoins). No sanction/AML/KYC/tax
 * evasion tooling: invoices record USD value at receipt, tx hash,
 * and processor IDs for accounting, and docs state record-keeping
 * obligations plainly. */

import { createHmac, timingSafeEqual } from "node:crypto";
import { cryptoPaymentsEnabled } from "@/lib/billing";
import type { PlanId } from "@/lib/plans";

export class CryptoDisabledError extends Error {
  code = "crypto_not_enabled" as const;
  constructor() {
    super("Crypto payments are launching soon — not open yet.");
    this.name = "CryptoDisabledError";
  }
}

export type CryptoProcessor = "mock" | "btcpay" | "nowpayments" | "coinbase";

export function cryptoProcessor(
  env: Record<string, string | undefined> = process.env,
): CryptoProcessor {
  const raw = (env.CRYPTO_PROCESSOR ?? "mock").trim().toLowerCase();
  return raw === "btcpay" || raw === "nowpayments" || raw === "coinbase"
    ? raw
    : "mock";
}

export interface CryptoInvoiceDraft {
  processor: CryptoProcessor;
  processorInvoiceId: string;
  checkoutUrl: string;
  expiresAt: Date;
}

/**
 * Create an invoice with the configured processor. Only `mock` is
 * implemented in this scaffold; real processors throw a clear
 * not-configured error until their adapter + credentials land, so a
 * flag flip alone can never half-open real payments.
 */
export async function createCryptoInvoice(
  args: { invoiceId: string; userId: string; plan: PlanId; amountUsdCents: number; appUrl: string },
  env: Record<string, string | undefined> = process.env,
): Promise<CryptoInvoiceDraft> {
  if (!cryptoPaymentsEnabled(env)) throw new CryptoDisabledError();
  const processor = cryptoProcessor(env);
  if (processor !== "mock") {
    throw new Error(
      `Crypto processor "${processor}" is not wired yet — see docs/billing.md activation steps`,
    );
  }
  if (env.NODE_ENV === "production" && env.CRYPTO_ALLOW_MOCK !== "1") {
    throw new Error("Mock crypto invoices are disabled in production");
  }
  const base = args.appUrl.replace(/\/+$/, "");
  return {
    processor,
    processorInvoiceId: `mock_${args.invoiceId}`,
    checkoutUrl: `${base}/pricing?cryptoInvoice=${encodeURIComponent(args.invoiceId)}`,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  };
}

export interface CryptoConfirmation {
  processorInvoiceId: string;
  txHash: string | null;
  cryptoCurrency: string | null;
  cryptoAmount: string | null;
  usdValueCents: number | null;
}

/** Verify a processor webhook HMAC (hex SHA-256 of the raw body). */
export function verifyCryptoWebhook(
  rawBody: string,
  signatureHeader: string | null,
  secret: string,
): boolean {
  if (!signatureHeader || !secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signatureHeader.trim().toLowerCase(), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Normalize a processor confirmation payload (mock shape today;
 * real adapters translate their payloads into this before calling). */
export function parseCryptoConfirmation(body: unknown): CryptoConfirmation | null {
  const b = body as Record<string, unknown> | null;
  if (!b || typeof b.processorInvoiceId !== "string") return null;
  return {
    processorInvoiceId: b.processorInvoiceId,
    txHash: typeof b.txHash === "string" ? b.txHash : null,
    cryptoCurrency:
      typeof b.cryptoCurrency === "string" ? b.cryptoCurrency : null,
    cryptoAmount: typeof b.cryptoAmount === "string" ? b.cryptoAmount : null,
    usdValueCents:
      typeof b.usdValueCents === "number" && Number.isFinite(b.usdValueCents)
        ? Math.round(b.usdValueCents)
        : null,
  };
}
