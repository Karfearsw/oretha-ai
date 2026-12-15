/* ── Stripe billing scaffold (flag-gated, test-mode ready) ───────────
 * No SDK dependency: Checkout/Portal via Stripe's REST API with
 * form-encoded bodies, webhook signatures verified with HMAC-SHA256
 * per Stripe's documented scheme. BILLING_ENABLED is off by default;
 * with the flag off every entry point throws BillingDisabledError
 * before any network call, so no charge is possible. Live keys are
 * refused unless BILLING_ALLOW_LIVE=1 is also set deliberately. */

import { createHmac, timingSafeEqual } from "node:crypto";
import { billingEnabled } from "@/lib/billing";
import { PLANS, stripePriceId, type PlanId } from "@/lib/plans";

export class BillingDisabledError extends Error {
  code = "billing_not_enabled" as const;
  constructor() {
    super("Billing is launching soon — checkout is not open yet.");
    this.name = "BillingDisabledError";
  }
}

export interface StripeConfig {
  secretKey: string;
  webhookSecret: string | null;
  testMode: boolean;
}

export function stripeConfig(
  env: Record<string, string | undefined> = process.env,
): StripeConfig {
  if (!billingEnabled(env)) throw new BillingDisabledError();
  const secretKey = (env.STRIPE_SECRET_KEY ?? "").trim();
  if (!secretKey) throw new Error("STRIPE_SECRET_KEY is not configured");
  const testMode = secretKey.startsWith("sk_test_");
  if (!testMode && env.BILLING_ALLOW_LIVE !== "1") {
    throw new Error(
      "Refusing live Stripe key: set BILLING_ALLOW_LIVE=1 only when intentionally going live",
    );
  }
  return {
    secretKey,
    webhookSecret: (env.STRIPE_WEBHOOK_SECRET ?? "").trim() || null,
    testMode,
  };
}

function formEncode(params: Record<string, string>): string {
  return new URLSearchParams(params).toString();
}

async function stripePost(
  cfg: StripeConfig,
  path: string,
  params: Record<string, string>,
  fetchImpl: typeof fetch = fetch,
): Promise<Record<string, unknown>> {
  const res = await fetchImpl(`https://api.stripe.com${path}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${cfg.secretKey}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: formEncode(params),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const err = json.error as { message?: string } | undefined;
    throw new Error(err?.message ?? `Stripe request failed (${res.status})`);
  }
  return json;
}

export async function createStripeCustomer(
  args: { userId: string; email: string; name?: string },
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const cfg = stripeConfig(env);
  const json = await stripePost(
    cfg,
    "/v1/customers",
    {
      email: args.email,
      ...(args.name ? { name: args.name } : {}),
      "metadata[userId]": args.userId,
    },
    fetchImpl,
  );
  if (typeof json.id !== "string") throw new Error("Stripe customer creation failed");
  return json.id;
}

export async function createCheckoutSession(
  args: {
    userId: string;
    plan: PlanId;
    customerId: string;
    appUrl: string;
  },
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<{ id: string; url: string }> {
  const cfg = stripeConfig(env);
  if (!PLANS[args.plan].purchasable) {
    throw new Error(`${PLANS[args.plan].name} is not purchasable yet`);
  }
  const priceId = stripePriceId(args.plan, env);
  if (!priceId) {
    throw new Error(
      `${PLANS[args.plan].stripePriceEnv} is not configured — create the Price in Stripe test mode first`,
    );
  }
  const base = args.appUrl.replace(/\/+$/, "");
  const json = await stripePost(
    cfg,
    "/v1/checkout/sessions",
    {
      mode: "subscription",
      customer: args.customerId,
      client_reference_id: args.userId,
      "line_items[0][price]": priceId,
      "line_items[0][quantity]": "1",
      success_url: `${base}/profile?billing=success`,
      cancel_url: `${base}/pricing?billing=cancelled`,
      "metadata[userId]": args.userId,
      "metadata[plan]": args.plan,
      "subscription_data[metadata][userId]": args.userId,
      "subscription_data[metadata][plan]": args.plan,
    },
    fetchImpl,
  );
  if (typeof json.id !== "string" || typeof json.url !== "string") {
    throw new Error("Stripe checkout session creation failed");
  }
  return { id: json.id, url: json.url };
}

export async function createPortalSession(
  args: { customerId: string; appUrl: string },
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<{ url: string }> {
  const cfg = stripeConfig(env);
  const base = args.appUrl.replace(/\/+$/, "");
  const json = await stripePost(
    cfg,
    "/v1/billing_portal/sessions",
    { customer: args.customerId, return_url: `${base}/profile` },
    fetchImpl,
  );
  if (typeof json.url !== "string") throw new Error("Stripe portal session failed");
  return { url: json.url };
}

/**
 * Verify a Stripe webhook signature header (`t=…,v1=…`) against the
 * raw body. Constant-time compare, 5-minute timestamp tolerance.
 */
export function verifyStripeSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string,
  opts?: { toleranceSeconds?: number; nowSeconds?: number },
): boolean {
  if (!signatureHeader || !webhookSecret) return false;
  const parts = new Map<string, string>();
  for (const piece of signatureHeader.split(",")) {
    const eq = piece.indexOf("=");
    if (eq > 0) parts.set(piece.slice(0, eq).trim(), piece.slice(eq + 1).trim());
  }
  const timestamp = Number(parts.get("t"));
  const signature = parts.get("v1");
  if (!Number.isFinite(timestamp) || !signature) return false;
  const now = opts?.nowSeconds ?? Math.floor(Date.now() / 1000);
  const tolerance = opts?.toleranceSeconds ?? 300;
  if (Math.abs(now - timestamp) > tolerance) return false;
  const expected = createHmac("sha256", webhookSecret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}
