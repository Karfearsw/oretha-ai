import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { billingSummary } from "@/lib/billing";

/* GET /api/billing — plan, limits, today's usage, free-pool state. */
export async function GET() {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await billingSummary(session.id));
}
