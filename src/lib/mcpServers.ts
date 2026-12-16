/* User-saved MCP server setups for the Connections hub.
 *
 * Honesty contract: Oretha does not run MCP servers yet. Saving a
 * server stores its setup (command/URL, arguments, env values) so it
 * is ready when the runtime rolls out. Status is always "saved" and
 * the health check says plainly that nothing was contacted — never a
 * fake Connected.
 *
 * Env values (tokens, keys) are AES-256-GCM-encrypted at rest with
 * the same scheme as connector credentials (agentmail encryptSecret)
 * and are never returned to the browser — only the env key NAMES. */

import { prisma } from "@/lib/prisma";
import { encryptSecret } from "@/lib/agentmail";
import type { McpTransport } from "@/lib/mcpCatalog";

export interface McpServerRow {
  id: string;
  name: string;
  catalogId: string | null;
  transport: McpTransport;
  target: string;
  args: string;
  envKeys: string[];
  status: "saved";
  lastHealthAt: string | null;
  lastHealthInfo: string | null;
  createdAt: string;
}

export interface McpServerInput {
  name: string;
  catalogId?: string | null;
  transport: McpTransport;
  target: string;
  args?: string;
  env?: Record<string, string>;
}

const ENV_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function validateMcpInput(
  input: McpServerInput,
): { ok: true; value: Required<McpServerInput> } | { ok: false; error: string } {
  const name = (input.name ?? "").trim();
  if (!name || name.length > 80)
    return { ok: false, error: "Give the server a name (up to 80 characters)." };
  const transport = input.transport;
  if (transport !== "stdio" && transport !== "http")
    return { ok: false, error: "Choose how this server runs: a command on a computer, or a web address." };
  const target = (input.target ?? "").trim();
  if (!target || target.length > 500)
    return {
      ok: false,
      error:
        transport === "stdio"
          ? "Enter the command that starts this server, for example npx."
          : "Enter the server's web address.",
    };
  if (transport === "http") {
    let url: URL;
    try {
      url = new URL(target);
    } catch {
      return { ok: false, error: "That web address does not look right — check it and try again." };
    }
    if (url.protocol !== "https:" && url.protocol !== "http:")
      return { ok: false, error: "The web address must start with https:// (or http:// for a server on your own computer)." };
  }
  const args = (input.args ?? "").trim();
  if (args.length > 1000)
    return { ok: false, error: "Those arguments are too long — keep them under 1000 characters." };
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(input.env ?? {})) {
    const cleanKey = key.trim();
    if (!cleanKey && !String(value ?? "").trim()) continue;
    if (!ENV_KEY_PATTERN.test(cleanKey))
      return { ok: false, error: `“${cleanKey}” is not a valid key name — use letters, numbers, and underscores.` };
    const cleanValue = String(value ?? "");
    if (cleanValue.length > 2000)
      return { ok: false, error: `The value for ${cleanKey} is too long.` };
    env[cleanKey] = cleanValue;
  }
  if (Object.keys(env).length > 20)
    return { ok: false, error: "That is more than 20 keys — trim the list and try again." };
  return {
    ok: true,
    value: {
      name,
      catalogId: input.catalogId ?? null,
      transport,
      target,
      args,
      env,
    },
  };
}

function toRow(row: {
  id: string;
  name: string;
  catalogId: string | null;
  transport: string;
  target: string;
  args: string;
  envKeys: string;
  lastHealthAt: Date | null;
  lastHealthInfo: string | null;
  createdAt: Date;
}): McpServerRow {
  let envKeys: string[] = [];
  try {
    const parsed = JSON.parse(row.envKeys) as unknown;
    if (Array.isArray(parsed))
      envKeys = parsed.filter((key): key is string => typeof key === "string");
  } catch {
    envKeys = [];
  }
  return {
    id: row.id,
    name: row.name,
    catalogId: row.catalogId,
    transport: row.transport === "http" ? "http" : "stdio",
    target: row.target,
    args: row.args,
    envKeys,
    status: "saved",
    lastHealthAt: row.lastHealthAt?.toISOString() ?? null,
    lastHealthInfo: row.lastHealthInfo,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listMcpServers(userId: string): Promise<McpServerRow[]> {
  const rows = await prisma.mcpServer.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });
  return rows.map(toRow);
}

export async function createMcpServer(
  userId: string,
  input: Required<McpServerInput>,
): Promise<McpServerRow> {
  const box = encryptSecret(JSON.stringify(input.env));
  const row = await prisma.mcpServer.create({
    data: {
      userId,
      name: input.name,
      catalogId: input.catalogId,
      transport: input.transport,
      target: input.target,
      args: input.args,
      envCipher: box.apiKeyCipher,
      iv: box.iv,
      authTag: box.authTag,
      envKeys: JSON.stringify(Object.keys(input.env)),
      status: "saved",
    },
  });
  return toRow(row);
}

export async function deleteMcpServer(
  userId: string,
  id: string,
): Promise<boolean> {
  const result = await prisma.mcpServer.deleteMany({ where: { id, userId } });
  return result.count > 0;
}

/* Honest health stub: the MCP runtime is not live, so nothing is
 * contacted. Records that plainly instead of faking a pass. */
export async function checkMcpHealth(
  userId: string,
  id: string,
): Promise<{ ok: boolean; info: string } | null> {
  const row = await prisma.mcpServer.findFirst({ where: { id, userId } });
  if (!row) return null;
  const info =
    "Saved and ready. Oretha does not run MCP servers yet, so nothing was contacted — this will become a real check when the runtime rolls out.";
  await prisma.mcpServer.update({
    where: { id: row.id },
    data: { lastHealthAt: new Date(), lastHealthInfo: info },
  });
  return { ok: false, info };
}
