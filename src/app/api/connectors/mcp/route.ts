import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { MCP_CATALOG, mcpEntry } from "@/lib/mcpCatalog";
import {
  checkMcpHealth,
  createMcpServer,
  deleteMcpServer,
  listMcpServers,
  validateMcpInput,
  type McpServerInput,
} from "@/lib/mcpServers";
import {
  SETUP_FINISHING_MESSAGE,
  isMissingSchemaError,
  setupFinishingResponse,
} from "@/lib/setupState";

/* MCP servers in the Connections hub.
 * GET    — catalog profiles + the user's saved servers (env values
 *          are never returned, only key names).
 * POST   — save a server setup (env encrypted at rest).
 * PUT    — honest health stub: nothing is contacted yet.
 * DELETE — remove a saved server (?id=…). */

export async function GET() {
  const session = await getSessionUser();
  if (!session)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const servers = await listMcpServers(session.id);
    return NextResponse.json({ catalog: MCP_CATALOG, servers, setupPending: false });
  } catch (err) {
    if (!isMissingSchemaError(err)) throw err;
    return NextResponse.json({
      catalog: MCP_CATALOG,
      servers: [],
      setupPending: true,
      message: SETUP_FINISHING_MESSAGE,
    });
  }
}

export async function POST(request: Request) {
  const session = await getSessionUser();
  if (!session)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as McpServerInput | null;
  if (!body || typeof body !== "object")
    return NextResponse.json({ ok: false, error: "That setup did not come through — try again." }, { status: 400 });
  if (body.catalogId && !mcpEntry(body.catalogId))
    return NextResponse.json({ ok: false, error: "That MCP profile is not in the catalog." }, { status: 400 });
  if (body.catalogId && mcpEntry(body.catalogId)?.availability === "coming_soon")
    return NextResponse.json(
      { ok: false, error: "That server is Coming soon — its setup opens later." },
      { status: 400 },
    );
  const verdict = validateMcpInput(body);
  if (!verdict.ok)
    return NextResponse.json({ ok: false, error: verdict.error }, { status: 400 });
  try {
    const server = await createMcpServer(session.id, verdict.value);
    return NextResponse.json({ ok: true, server });
  } catch (err) {
    if (isMissingSchemaError(err)) return setupFinishingResponse();
    throw err;
  }
}

export async function PUT(request: Request) {
  const session = await getSessionUser();
  if (!session)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { id?: string } | null;
  if (!body?.id)
    return NextResponse.json({ ok: false, error: "bad_request" }, { status: 400 });
  try {
    const result = await checkMcpHealth(session.id, body.id);
    if (!result)
      return NextResponse.json({ ok: false, error: "That saved server was not found." }, { status: 404 });
    return NextResponse.json({ ok: result.ok, info: result.info });
  } catch (err) {
    if (isMissingSchemaError(err)) return setupFinishingResponse();
    throw err;
  }
}

export async function DELETE(request: Request) {
  const session = await getSessionUser();
  if (!session)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id");
  if (!id)
    return NextResponse.json({ ok: false, error: "bad_request" }, { status: 400 });
  try {
    const deleted = await deleteMcpServer(session.id, id);
    if (!deleted)
      return NextResponse.json({ ok: false, error: "That saved server was not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (isMissingSchemaError(err)) return setupFinishingResponse();
    throw err;
  }
}
