/* Billing/free-tier smoke checks.
 * Run against a THROWAWAY database:
 *   DATABASE_URL=file:/tmp/oretha-billing-check.db \
 *     ./node_modules/.bin/prisma migrate deploy
 *   DATABASE_URL=file:/tmp/oretha-billing-check.db \
 *     node --experimental-strip-types scripts/billing-check.mts
 * Covers: pool order + exhausted skip, per-user cap, provider claim
 * caps, pool rotation on 429 (mock fetch), webhook signature
 * rejection, flags-off = no checkout, mock crypto activation. */

import { createHmac } from "node:crypto";
import { register } from "node:module";

register("./alias-loader.mjs", import.meta.url);

let failures = 0;
function check(name: string, ok: boolean, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

async function main() {
  const { PLANS, assertWorkflowCount, PlanLimitError } = await import(
    "../src/lib/plans.ts"
  );
  const { freePoolConfigs, selectAvailablePool, freePoolDailyCapacity } =
    await import("../src/lib/freePool.ts");
  const {
    verifyStripeSignature,
    createCheckoutSession,
    BillingDisabledError,
  } = await import("../src/lib/stripeBilling.ts");
  const { createCryptoInvoice, CryptoDisabledError, verifyCryptoWebhook } =
    await import("../src/lib/cryptoBilling.ts");

  // ── Plan definitions ──
  check("free plan caps", PLANS.free.maxAgents === 3 && PLANS.free.maxWorkflows === 1 && PLANS.free.dailyMessages === 20);
  check("pro plan caps", PLANS.pro.maxWorkflows === 5 && PLANS.pro.dailyMessages === 1000);
  let workflowThrew = false;
  try {
    assertWorkflowCount("free", 1);
  } catch (e) {
    workflowThrew = e instanceof PlanLimitError;
  }
  check("workflow cap throws PlanLimitError", workflowThrew);

  // ── Pool config + ordering + exhausted skip ──
  const env = {
    LLM_FREE_GROQ_API_KEY: "test-groq",
    LLM_FREE_GEMINI_API_KEY: "test-gemini",
    LLM_FREE_OPENROUTER_API_KEY: "test-or",
  };
  const pool = freePoolConfigs(env);
  check(
    "pool order groq→gemini→openrouter",
    pool.map((c) => c.provider).join(",") === "groq,gemini,openrouter",
    pool.map((c) => c.provider).join(","),
  );
  check("pool capacity 170/day", freePoolDailyCapacity(pool) === 170);
  const available = selectAvailablePool(pool, [
    { provider: "groq", model: pool[0].model, requests: 100, exhausted: false },
    { provider: "gemini", model: pool[1].model, requests: 3, exhausted: true },
  ]);
  check(
    "exhausted/at-cap providers skipped",
    available.length === 1 && available[0].provider === "openrouter",
  );
  const legacy = freePoolConfigs({
    LLM_FREE_PROVIDER: "groq",
    LLM_FREE_API_KEY: "legacy-key",
  });
  check("legacy LLM_FREE_* folds into pool", legacy.length === 1 && legacy[0].provider === "groq");

  // ── Flags off = no checkout possible ──
  let checkoutBlocked = false;
  try {
    await createCheckoutSession(
      { userId: "u1", plan: "pro", customerId: "cus_x", appUrl: "http://localhost" },
      {},
      (async () => {
        throw new Error("network must not be called");
      }) as typeof fetch,
    );
  } catch (e) {
    checkoutBlocked = e instanceof BillingDisabledError;
  }
  check("flags off: checkout throws before network", checkoutBlocked);

  let cryptoBlocked = false;
  try {
    await createCryptoInvoice(
      { invoiceId: "i1", userId: "u1", plan: "pro", amountUsdCents: 100, appUrl: "http://localhost" },
      {},
    );
  } catch (e) {
    cryptoBlocked = e instanceof CryptoDisabledError;
  }
  check("flags off: crypto invoice throws", cryptoBlocked);

  // ── Webhook signatures ──
  const secret = "whsec_test";
  const body = JSON.stringify({ id: "evt_1", type: "invoice.paid" });
  const t = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  check("stripe signature accepted", verifyStripeSignature(body, `t=${t},v1=${sig}`, secret));
  check("stripe bad signature rejected", !verifyStripeSignature(body, `t=${t},v1=deadbeef`, secret));
  check("stripe stale signature rejected", !verifyStripeSignature(body, `t=${t - 3600},v1=${sig}`, secret));
  const cryptoSig = createHmac("sha256", "crypto-secret").update(body).digest("hex");
  check("crypto signature accepted", verifyCryptoWebhook(body, cryptoSig, "crypto-secret"));
  check("crypto bad signature rejected", !verifyCryptoWebhook(body, "deadbeef", "crypto-secret"));

  // ── DB-backed: per-user cap, provider claims, rotation, crypto ──
  if (!process.env.DATABASE_URL) {
    console.log("SKIP DB checks (DATABASE_URL not set)");
  } else {
    process.env.LLM_FREE_GROQ_API_KEY = "test-groq";
    process.env.LLM_FREE_GEMINI_API_KEY = "test-gemini";
    delete process.env.LLM_API_KEY;
    const { prisma } = await import("../src/lib/prisma.ts");
    const billing = await import("../src/lib/billing.ts");
    const { streamChatWithTools, lastServedInfo } = await import("../src/lib/llm.ts");

    const user = await prisma.user.create({
      data: {
        email: `billing-check-${Date.now()}@example.com`,
        passwordHash: "x",
        name: "Billing Check",
        setupCompleted: true,
      },
      select: { id: true },
    });

    // Per-user cap: 20 reservations pass, 21st throws.
    let reserved = 0;
    let capHit = false;
    for (let i = 0; i < 25; i++) {
      try {
        await billing.reserveChatUsage(user.id);
        reserved++;
      } catch (e) {
        capHit = e instanceof PlanLimitError;
        break;
      }
    }
    check("per-user free cap = 20", reserved === 20 && capHit, `reserved=${reserved}`);

    // Provider claim caps: tiny cap config claims once, then refuses.
    const tiny = { ...pool[0], model: "smoke-tiny", dailyRequestCap: 1 };
    const first = await billing.claimProviderAttempt(tiny);
    const second = await billing.claimProviderAttempt(tiny);
    check("provider claim cap enforced", first === true && second === false);

    // Pool rotation: Groq 429s, Gemini answers. Mock global fetch.
    const realFetch = globalThis.fetch;
    const seen: string[] = [];
    globalThis.fetch = (async (url: string | URL) => {
      const u = String(url);
      seen.push(u);
      if (u.includes("groq")) {
        return new Response("rate limited", { status: 429 });
      }
      const sse =
        'data: {"choices":[{"delta":{"content":"hello from pool"}}]}\n\ndata: [DONE]\n\n';
      return new Response(sse, {
        status: 200,
        headers: { "content-type": "text/event-stream" },
      });
    }) as typeof fetch;
    try {
      let text = "";
      for await (const ev of streamChatWithTools(
        [{ role: "user", content: "hi" }],
        undefined,
        { userId: user.id, plan: "free" },
      )) {
        if (ev.type === "text") text += ev.delta;
      }
      check("pool rotates on 429", text.includes("hello from pool"), `seen=${seen.join(" | ")}`);
      check("lastServed = gemini/free", lastServedInfo()?.provider === "gemini" && lastServedInfo()?.tier === "free");
    } finally {
      globalThis.fetch = realFetch;
    }

    // Mock crypto activation path (lib level).
    const draft = await createCryptoInvoice(
      { invoiceId: "smoke1", userId: user.id, plan: "pro", amountUsdCents: 1200, appUrl: "http://localhost" },
      { CRYPTO_PAYMENTS_ENABLED: "1", CRYPTO_PROCESSOR: "mock", NODE_ENV: "test" },
    );
    check("mock crypto invoice created", draft.processorInvoiceId === "mock_smoke1");
    await billing.activateEntitlement({
      userId: user.id,
      plan: "pro",
      provider: "crypto",
      cryptoProcessor: "mock",
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });
    const ent = await billing.getEntitlement(user.id);
    check("crypto activation grants pro", ent.plan === "pro" && ent.provider === "crypto");

    await prisma.user.delete({ where: { id: user.id } }).catch(() => null);
    await prisma.$disconnect().catch(() => null);
  }

  console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
