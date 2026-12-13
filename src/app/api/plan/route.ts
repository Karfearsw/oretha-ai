import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { billingEnabled, billingSummary } from "@/lib/billing";

/* GET /api/plan — entitlement + usage summary. */
export async function GET() {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const summary = await billingSummary(session.id);
  return NextResponse.json(summary);
}

/* PUT /api/plan — legacy self-serve switch, early access only.
 * While BILLING_ENABLED is off, switching free↔pro stays available so
 * existing early-access behavior does not break. The moment billing
 * is enabled this endpoint refuses: paid plan changes then come only
 * from verified Stripe webhooks / confirmed crypto invoices. */
export async function PUT(req: Request) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  if (billingEnabled()) {
    return NextResponse.json(
      {
        error: "billing_managed",
        message: "Plan changes go through checkout now — see /pricing.",
      },
      { status: 403 },
    );
  }

  const body = (await req.json().catch(() => null)) as { plan?: string } | null;
  const plan = body?.plan?.trim().toLowerCase();
  if (!plan || !["free", "pro"].includes(plan))
    return NextResponse.json({ error: "bad_plan" }, { status: 400 });

  await prisma.user.update({ where: { id: session.id }, data: { plan } });
  return NextResponse.json({ ok: true, plan, earlyAccess: true });
}
