/* MCP server catalog: profiles for the Connections hub's MCP tab.
 *
 * Plain language first: an MCP server is a small program that gives
 * Oretha extra tools (files, GitHub, a database…). This catalog lists
 * well-known servers with honest status:
 * - "config"  — Available via config: you can save the server's setup
 *   (command/URL + keys, encrypted) in Oretha today. Oretha does not
 *   run MCP servers yet, so a saved server shows "Saved · not running
 *   yet" — never a fake Connected.
 * - "coming_soon" — profile only, setup opens later.
 *
 * Data only. Storage lives in mcpServers.ts. */

export type McpAvailability = "config" | "coming_soon";
export type McpTransport = "stdio" | "http";

export interface McpCatalogEntry {
  id: string;
  name: string;
  desc: string;
  /** ConnectorIcon glyph id — brand glyphs reused where they exist. */
  icon: string;
  brandColor: string;
  availability: McpAvailability;
  transport: McpTransport;
  /** Example command (stdio) or URL (http) the user can adapt. */
  exampleTarget: string;
  exampleArgs: string;
  /** Env var NAMES the server usually needs (values are the user's). */
  envKeys: string[];
  enables: string[];
  setupSteps: string[];
  docsUrl?: string;
}

export const MCP_CATALOG: McpCatalogEntry[] = [
  {
    id: "mcp-filesystem",
    name: "Filesystem",
    desc: "Let Oretha read and write files in folders you choose",
    icon: "mcp-filesystem",
    brandColor: "#d4a017",
    availability: "config",
    transport: "stdio",
    exampleTarget: "npx",
    exampleArgs: "-y @modelcontextprotocol/server-filesystem /path/to/folder",
    envKeys: [],
    enables: ["Read files in allowed folders", "Create and edit documents", "Search your folders"],
    setupSteps: [
      "Pick the folder Oretha may use — start with one project folder, not your whole drive.",
      "Save the command with that folder path. Nothing runs until the MCP runtime rolls out.",
    ],
    docsUrl: "https://github.com/modelcontextprotocol/servers/tree/main/src/filesystem",
  },
  {
    id: "mcp-github",
    name: "GitHub (MCP)",
    desc: "Issues, pull requests, and repos as tools for Oretha",
    icon: "github",
    brandColor: "#f5f5f5",
    availability: "config",
    transport: "stdio",
    exampleTarget: "npx",
    exampleArgs: "-y @modelcontextprotocol/server-github",
    envKeys: ["GITHUB_PERSONAL_ACCESS_TOKEN"],
    enables: ["Search issues and pull requests", "Read repository files", "Prepare code changes"],
    setupSteps: [
      "Create a GitHub token with the smallest repository access you need.",
      "Save it as the GITHUB_PERSONAL_ACCESS_TOKEN value below — it is stored encrypted and never shown again.",
    ],
    docsUrl: "https://github.com/modelcontextprotocol/servers/tree/main/src/github",
  },
  {
    id: "mcp-slack",
    name: "Slack (MCP)",
    desc: "Channels and messages as tools for Oretha",
    icon: "slack",
    brandColor: "#e01e5a",
    availability: "config",
    transport: "stdio",
    exampleTarget: "npx",
    exampleArgs: "-y @modelcontextprotocol/server-slack",
    envKeys: ["SLACK_BOT_TOKEN", "SLACK_TEAM_ID"],
    enables: ["List channels", "Read channel history", "Draft messages for your approval"],
    setupSteps: [
      "Create a Slack app, add the bot scopes you need, and install it to your workspace.",
      "Save the bot token and team ID below — stored encrypted, never shown again.",
    ],
    docsUrl: "https://github.com/modelcontextprotocol/servers/tree/main/src/slack",
  },
  {
    id: "mcp-postgres",
    name: "Postgres",
    desc: "Ask questions of a Postgres database, read-only",
    icon: "mcp-postgres",
    brandColor: "#336791",
    availability: "config",
    transport: "stdio",
    exampleTarget: "npx",
    exampleArgs: "-y @modelcontextprotocol/server-postgres postgresql://user:pass@host/db",
    envKeys: [],
    enables: ["Inspect tables", "Run read-only queries", "Explain your data in plain language"],
    setupSteps: [
      "Use a read-only database user — never your main admin login.",
      "Put the connection string in the arguments. It is stored encrypted with the rest of the setup.",
    ],
    docsUrl: "https://github.com/modelcontextprotocol/servers/tree/main/src/postgres",
  },
  {
    id: "mcp-browser",
    name: "Browser",
    desc: "Let Oretha open and read web pages with a real browser",
    icon: "mcp-browser",
    brandColor: "#7c5cff",
    availability: "coming_soon",
    transport: "stdio",
    exampleTarget: "npx",
    exampleArgs: "-y @playwright/mcp@latest",
    envKeys: [],
    enables: ["Open pages and read them", "Fill forms with your approval", "Check live prices and status"],
    setupSteps: [
      "Browser control needs the Oretha companion on your computer, so setup opens with that rollout.",
      "This stays Coming soon until then — no fake Connected state.",
    ],
    docsUrl: "https://github.com/microsoft/playwright-mcp",
  },
  {
    id: "mcp-memory",
    name: "Memory",
    desc: "A knowledge graph Oretha can remember across chats",
    icon: "mcp-memory",
    brandColor: "#e1306c",
    availability: "config",
    transport: "stdio",
    exampleTarget: "npx",
    exampleArgs: "-y @modelcontextprotocol/server-memory",
    envKeys: [],
    enables: ["Remember people, projects, and facts", "Recall them in later chats"],
    setupSteps: [
      "No keys needed. Save the command and Oretha will offer it when the MCP runtime rolls out.",
    ],
    docsUrl: "https://github.com/modelcontextprotocol/servers/tree/main/src/memory",
  },
  {
    id: "mcp-fetch",
    name: "Fetch (web pages)",
    desc: "Turn a web page into clean text Oretha can read",
    icon: "mcp-fetch",
    brandColor: "#0a8a7a",
    availability: "config",
    transport: "stdio",
    exampleTarget: "uvx",
    exampleArgs: "mcp-server-fetch",
    envKeys: [],
    enables: ["Read articles and docs by URL", "Summarize pages you share"],
    setupSteps: [
      "No keys needed. Save the command and Oretha will offer it when the MCP runtime rolls out.",
    ],
    docsUrl: "https://github.com/modelcontextprotocol/servers/tree/main/src/fetch",
  },
  {
    id: "mcp-drive",
    name: "Google Drive (MCP)",
    desc: "Search and read Drive files as tools for Oretha",
    icon: "drive",
    brandColor: "#34a853",
    availability: "coming_soon",
    transport: "stdio",
    exampleTarget: "npx",
    exampleArgs: "-y @modelcontextprotocol/server-gdrive",
    envKeys: [],
    enables: ["Search Drive", "Read documents and sheets"],
    setupSteps: [
      "The Google connector in the Connectors tab already covers Drive today.",
      "This MCP version stays Coming soon until it adds something the connector cannot do.",
    ],
    docsUrl: "https://github.com/modelcontextprotocol/servers/tree/main/src/gdrive",
  },
];

export function mcpEntry(id: string): McpCatalogEntry | undefined {
  return MCP_CATALOG.find((entry) => entry.id === id);
}
