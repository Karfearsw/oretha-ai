import { NextResponse } from "next/server";
import {
  SETUP_FINISHING_MESSAGE,
  isMissingSchemaError,
  setupFinishingResponse,
} from "@/lib/setupState";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import {
  CONNECTOR_CATALOG,
  connectorEntry,
  createInboundWebhook,
  deleteConnector,
  getConnectorCredential,
  markConnectorHealth,
  saveConnectorToken,
  validateConnector,
  type ConnectorFields,
  type ConnectorKind,
} from "@/lib/connectors";
import { connectorUsedBy, isGoogleService } from "@/lib/connectorCatalog";
import {
  checkGoogleHealth,
  disconnectGoogle,
  googleConfigured,
  googleServicesForScopes,
} from "@/lib/googleConnector";

function parseJson(value: string | null | undefined): Record<string, unknown> {
  try {
    const parsed = JSON.parse(value || "{}") as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function parseScopes(value: string | null | undefined): string[] {
  try {
    const parsed = JSON.parse(value || "[]") as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((scope): scope is string => typeof scope === "string")
      : [];
  } catch {
    return [];
  }
}

/* GET /api/connectors — catalog profiles with real per-user state. */
export async function GET() {
  const session = await getSessionUser();
  if (!session)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  // Pre-migration database (new connector columns/tables not there
  // yet): still return the FULL static catalog below with a
  // setup-pending status — never a 500, never a subset. The mailbox
  // table predates those migrations, so email state can still load.
  let setupPending = false;
  const rows = await prisma.connector
    .findMany({ where: { userId: session.id } })
    .catch((err: unknown) => {
      if (!isMissingSchemaError(err)) throw err;
      setupPending = true;
      return [];
    });
  const mailbox = await prisma.mailbox
    .findFirst({ where: { userId: session.id } })
    .catch((err: unknown) => {
      if (!isMissingSchemaError(err)) throw err;
      setupPending = true;
      return null;
    });
  const byKind = new Map(rows.map((row) => [row.kind, row]));
  const googleRow = byKind.get("google");
  const googleScopes = parseScopes(googleRow?.scopes);
  const googleServices = googleServicesForScopes(googleScopes);
  const googleReady = googleConfigured();

  const connectors = CONNECTOR_CATALOG.map((entry) => {
    if (setupPending && entry.id !== "email") {
      return {
        ...entry,
        status: "setup_pending" as const,
        connected: false,
        meta: null,
        accountLabel: null,
        grantedScopes: [],
        services: [],
        lastSyncAt: null,
        lastSyncInfo: null,
        lastHealthAt: null,
        lastHealthInfo: null,
        setupNeeded: false,
        setupPending: true,
      };
    }

    if (entry.id === "email") {
      return {
        ...entry,
        availability: "available" as const,
        status: mailbox ? "connected" : "available",
        connected: Boolean(mailbox),
        meta: mailbox ? { address: mailbox.address } : null,
        accountLabel: mailbox?.address ?? null,
        grantedScopes: [],
        services: [],
        lastSyncAt: mailbox?.lastSyncAt?.toISOString() ?? null,
        lastSyncInfo: mailbox ? "mailroom" : null,
        lastHealthAt: null,
        lastHealthInfo: null,
        helpHref: "/office/inbox",
      };
    }

    if (entry.id === "google" || entry.googleService) {
      const serviceConnected = entry.googleService
        ? googleServices.includes(entry.googleService)
        : Boolean(googleRow);
      const availability = googleReady ? "available" : "setup_needed";
      return {
        ...entry,
        availability,
        status: serviceConnected
          ? googleRow?.status === "needs_attention"
            ? "needs_attention"
            : "connected"
          : availability,
        connected: serviceConnected,
        meta: googleRow ? parseJson(googleRow.meta) : null,
        accountLabel: googleRow?.accountLabel ?? null,
        grantedScopes: googleScopes,
        services: googleServices,
        lastSyncAt: googleRow?.lastSyncAt?.toISOString() ?? null,
        lastSyncInfo: googleRow?.lastSyncInfo ?? null,
        lastHealthAt: googleRow?.lastHealthAt?.toISOString() ?? null,
        lastHealthInfo: googleRow?.lastHealthInfo ?? null,
        setupNeeded: !googleReady,
      };
    }

    const row = byKind.get(entry.id);
    return {
      ...entry,
      status: row
        ? row.status === "needs_attention"
          ? "needs_attention"
          : "connected"
        : entry.availability,
      connected: Boolean(row),
      meta: row ? parseJson(row.meta) : null,
      accountLabel: row?.accountLabel ?? null,
      grantedScopes: parseScopes(row?.scopes),
      services: [],
      lastSyncAt: row?.lastSyncAt?.toISOString() ?? null,
      lastSyncInfo: row?.lastSyncInfo ?? null,
      lastHealthAt: row?.lastHealthAt?.toISOString() ?? null,
      lastHealthInfo: row?.lastHealthInfo ?? null,
      setupNeeded: false,
    };
  });

  return NextResponse.json({
    /* Explicit icon id + used-by programs on every profile, so any
     * surface can render the brand mark and where it feeds. */
    connectors: connectors.map((entry) => ({
      ...entry,
      icon: entry.id,
      usedBy: connectorUsedBy(entry.id),
    })),
    googleConfigured: googleReady,
    setupPending,
    ...(setupPending ? { message: SETUP_FINISHING_MESSAGE } : {}),
  });
}

/* PUT /api/connectors — validate credentials live, then store encrypted.
 * Body: { kind, apiKey?, fields? }. Inbound webhook takes no fields and
 * returns its generated secret exactly once. */
async function putConnectorHandler(req: Request) {
  const session = await getSessionUser();
  if (!session)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as {
    kind?: string;
    apiKey?: string;
    fields?: ConnectorFields;
  } | null;
  const kind = body?.kind as ConnectorKind | undefined;
  const entry = kind ? connectorEntry(kind) : undefined;
  if (!kind || !entry)
    return NextResponse.json({ error: "unknown_connector" }, { status: 400 });

  if (kind === "webhook") {
    const created = await createInboundWebhook(session.id);
    return NextResponse.json({
      ok: true,
      webhook: {
        id: created.id,
        secret: created.secret,
        path: created.path,
        url: new URL(created.path, new URL(req.url).origin).toString(),
        header: "x-oretha-webhook-secret",
      },
    });
  }

  if (!entry.keyConnectable || entry.availability !== "available") {
    return NextResponse.json(
      {
        ok: false,
        error:
          entry.availability === "coming_soon"
            ? "This connector is coming soon — it cannot be connected yet."
            : "This connector needs setup before it can be connected.",
      },
      { status: 400 },
    );
  }

  const fields: ConnectorFields = { ...(body?.fields ?? {}) };
  if (body?.apiKey?.trim() && !fields.apiKey) fields.apiKey = body.apiKey.trim();
  for (const field of entry.fields ?? []) {
    const value = fields[field.name]?.trim() ?? "";
    if (field.required && !value) {
      return NextResponse.json(
        { ok: false, error: `Enter ${field.label.toLowerCase()} to continue.` },
        { status: 400 },
      );
    }
    if (value.length > 2000) {
      return NextResponse.json(
        { ok: false, error: `${field.label} is too long — check what you pasted.` },
        { status: 400 },
      );
    }
    fields[field.name] = value;
  }
  const credential =
    Object.keys(fields).length === 1 && fields.apiKey
      ? fields.apiKey
      : JSON.stringify(fields);
  if (credential.length < 8 || credential.length > 8000) {
    return NextResponse.json(
      { ok: false, error: "Those credentials do not look complete — check them and try again." },
      { status: 400 },
    );
  }

  const verdict = await validateConnector(kind, credential, fields);
  if (!verdict.ok)
    return NextResponse.json({ ok: false, error: verdict.error }, { status: 400 });

  await saveConnectorToken(session.id, kind, credential, verdict.meta, {
    authType: entry.authType,
    accountLabel:
      typeof verdict.meta.name === "string" ? verdict.meta.name : null,
  });
  return NextResponse.json({ ok: true, meta: verdict.meta });
}

/* POST /api/connectors — live health check / test ping. Body: { kind }. */
async function postConnectorHandler(req: Request) {
  const session = await getSessionUser();
  if (!session)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { kind?: string } | null;
  const kind = body?.kind as ConnectorKind | undefined;
  const entry = kind ? connectorEntry(kind) : undefined;
  if (!kind || !entry)
    return NextResponse.json({ error: "unknown_connector" }, { status: 400 });

  if (kind === "google" || isGoogleService(kind)) {
    const health = await checkGoogleHealth(session.id);
    return NextResponse.json({
      ok: health.ok,
      services: health.services,
      checks: health.checks,
      ...(health.error ? { error: health.error } : {}),
    });
  }

  if (kind === "email") {
    const mailbox = await prisma.mailbox.findFirst({
      where: { userId: session.id },
      select: { address: true },
    });
    return NextResponse.json({
      ok: Boolean(mailbox),
      ...(mailbox ? {} : { error: "AgentMail is not set up yet." }),
    });
  }

  const stored = await getConnectorCredential(session.id, kind);
  if (!stored)
    return NextResponse.json({ error: "not_connected" }, { status: 404 });

  if (kind === "webhook") {
    const origin = new URL(req.url).origin;
    const res = await fetch(`${origin}/api/connectors/webhook/${stored.row.id}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-oretha-webhook-secret": stored.credential,
      },
      body: JSON.stringify({ event: "connector.test", source: "oretha" }),
      signal: AbortSignal.timeout(12_000),
    }).catch(() => null);
    const ok = Boolean(res?.ok);
    await markConnectorHealth(
      stored.row.id,
      ok,
      ok ? "Test ping received" : "Test ping failed",
    );
    return NextResponse.json({
      ok,
      ...(ok ? {} : { error: "The webhook test ping failed — create a new webhook secret and try again." }),
    });
  }

  if (!entry.keyConnectable)
    return NextResponse.json({ error: "health_not_supported" }, { status: 400 });

  const verdict = await validateConnector(kind, stored.credential);
  await markConnectorHealth(
    stored.row.id,
    verdict.ok,
    verdict.ok ? "Verified live" : verdict.error,
  );
  if (!verdict.ok)
    return NextResponse.json({ ok: false, error: verdict.error });
  return NextResponse.json({ ok: true, meta: verdict.meta });
}

/* DELETE /api/connectors?kind=github — disconnect after UI confirmation.
 * Google services disconnect the whole Google grant and revoke tokens. */
async function deleteConnectorHandler(req: Request) {
  const session = await getSessionUser();
  if (!session)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const kind = new URL(req.url).searchParams.get("kind") as ConnectorKind | null;
  if (!kind || kind === "email" || !connectorEntry(kind))
    return NextResponse.json({ error: "bad_request" }, { status: 400 });

  if (kind === "google" || isGoogleService(kind)) {
    const result = await disconnectGoogle(session.id);
    return NextResponse.json({ ok: true, revoked: result.revoked });
  }
  await deleteConnector(session.id, kind);
  return NextResponse.json({ ok: true });
}

/* Write paths get the same graceful state as GET: a pre-migration
 * database answers "setup finishing" (503), never a raw 500. */
async function withSetupGuard(run: () => Promise<Response>) {
  try {
    return await run();
  } catch (err) {
    if (isMissingSchemaError(err)) return setupFinishingResponse();
    throw err;
  }
}

export async function PUT(req: Request) {
  return withSetupGuard(() => putConnectorHandler(req));
}

export async function POST(req: Request) {
  return withSetupGuard(() => postConnectorHandler(req));
}

export async function DELETE(req: Request) {
  return withSetupGuard(() => deleteConnectorHandler(req));
}
