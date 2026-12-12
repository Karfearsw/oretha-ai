import { NextResponse } from "next/server";
import { recordInboundWebhookEvent } from "@/lib/connectors";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const secret = req.headers.get("x-oretha-webhook-secret") ?? "";
  const raw = await req.text().catch(() => "");
  if (raw.length > 64_000) {
    return NextResponse.json({ error: "payload_too_large" }, { status: 413 });
  }
  let eventType = req.headers.get("x-oretha-event") ?? "webhook.event";
  try {
    const parsed = JSON.parse(raw || "{}") as { event?: unknown; type?: unknown };
    if (typeof parsed.event === "string") eventType = parsed.event;
    else if (typeof parsed.type === "string") eventType = parsed.type;
  } catch {
    // Non-JSON events are accepted; only the event label is recorded.
  }
  const accepted = await recordInboundWebhookEvent(id, secret, eventType);
  if (!accepted) {
    // Generic 404: do not reveal whether the endpoint id exists.
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, received: true }, { status: 202 });
}
