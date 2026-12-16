/* Pricing consistency checks: page numbers = plans.ts = metering.
 *   node --experimental-strip-types scripts/pricing-check.mts
 */
import { register } from "node:module";
import { readFileSync } from "node:fs";

register("./alias-loader.mjs", import.meta.url);

let failures = 0;
function check(name: string, ok: boolean, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

async function main() {
  const {
    PLANS, CREDIT_PACKS, CREDIT_BURN, SPECIALIST_AGENTS, COMPARISON,
    FOUNDER_RATE, priceLabel,
  } = await import("../src/lib/plans.ts");
  const { pilotDailyMinutes } = await import("../src/lib/pilot.ts");

  // Owner pricing (Dec 16, 2026)
  check("Pro $12/mo", PLANS.pro.monthlyUsd === 12);
  check("Pro $120/yr = 2 months free", PLANS.pro.annualUsd === 12 * 10);
  check("Team $25/seat/mo", PLANS.team.monthlyUsd === 25 && PLANS.team.perSeat);
  check("Team $250/seat/yr", PLANS.team.annualUsd === 250);
  check("Free $0", PLANS.free.monthlyUsd === 0);
  check("BYOK Pro $8", PLANS.pro.byokMonthlyUsd === 8);
  check("Founder rate 100 @ $12", FOUNDER_RATE.seats === 100 && FOUNDER_RATE.monthlyUsd === 12);
  check("priceLabel Pro", priceLabel("pro", {}) === "$12");
  check("priceLabel env override wins", priceLabel("pro", { PRO_PRICE_LABEL: "$9" }) === "$9");

  // Metering consistency
  check("Pilot minutes 5/120/300", pilotDailyMinutes("free") === 5 && pilotDailyMinutes("pro") === 120 && pilotDailyMinutes("team") === 300);
  check("Koloqua minutes 10/120/300", PLANS.free.koloquaDailyMinutes === 10 && PLANS.pro.koloquaDailyMinutes === 120 && PLANS.team.koloquaDailyMinutes === 300);
  check("Messages 20/1000/5000", PLANS.free.dailyMessages === 20 && PLANS.pro.dailyMessages === 1000 && PLANS.team.dailyMessages === 5000);

  // Credits + agents
  check("Credit packs 5/100 15/350 40/1000",
    CREDIT_PACKS.map((p) => `${p.usd}/${p.credits}`).join(" ") === "5/100 15/350 40/1000");
  check("Burn table 4 rows", CREDIT_BURN.length === 4);
  check("4 specialists @ $9 rolling-out",
    SPECIALIST_AGENTS.length === 4 && SPECIALIST_AGENTS.every((a) => a.monthlyUsd === 9 && a.status === "rolling-out"));
  check("Specialists included 0/2/4",
    PLANS.free.includedSpecialists === 0 && PLANS.pro.includedSpecialists === 2 && PLANS.team.includedSpecialists === 4);
  check("Comparison rows complete", COMPARISON.length >= 15 && COMPARISON.every((r) => r.label && r.free !== undefined && r.pro !== undefined && r.team !== undefined));

  // Page consumes plans.ts, no hard-coded price drift, no competitor names
  const raw = readFileSync(new URL("../src/app/pricing/PricingExperience.tsx", import.meta.url), "utf8");
  const page = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  check("Page imports plans.ts", page.includes('from "@/lib/plans"'));
  check("No competitor name-drops", !/chatgpt|openai|claude|gemini/i.test(page));
  check("No fake counter/testimonial copy", !/testimonial|spots left|only \d+ left/i.test(page));
  check("Honest waitlist CTA present", page.includes("waitlist"));

  console.log(failures ? `\n${failures} FAILURES` : "\nALL PASS");
  process.exit(failures ? 1 : 0);
}

main();
