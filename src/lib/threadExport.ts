/* Chat export formatting (2026-12-12): one thread or many, Markdown
 * or JSON. Pure functions — ownership is checked by the API routes
 * before anything reaches here. */

export interface ExportMessage {
  role: string;
  content: string;
  createdAt: Date;
}

export interface ExportThread {
  id: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
  messages: ExportMessage[];
}

export type ExportFormat = "md" | "json";

export function parseExportFormat(value: string | null | undefined): ExportFormat {
  return value === "json" ? "json" : "md";
}

function roleLabel(role: string): string {
  if (role === "user") return "You";
  if (role === "assistant-error") return "Oretha (delivery failed)";
  return "Oretha";
}

function threadToMarkdown(t: ExportThread): string {
  const lines = [
    `# ${t.title || "Untitled chat"}`,
    "",
    `_Exported from Oretha AI · created ${t.createdAt.toISOString()} · updated ${t.updatedAt.toISOString()}_`,
    "",
  ];
  for (const m of t.messages) {
    lines.push(
      `**${roleLabel(m.role)}** · ${m.createdAt.toISOString()}`,
      "",
      m.content,
      "",
    );
  }
  return lines.join("\n");
}

export function threadsToExport(
  threads: ExportThread[],
  format: ExportFormat,
): { body: string; contentType: string; extension: string } {
  if (format === "json") {
    return {
      body: JSON.stringify(
        {
          exportedFrom: "Oretha AI",
          exportedAt: new Date().toISOString(),
          threads: threads.map((t) => ({
            id: t.id,
            title: t.title,
            createdAt: t.createdAt.toISOString(),
            updatedAt: t.updatedAt.toISOString(),
            messages: t.messages.map((m) => ({
              role: m.role,
              content: m.content,
              createdAt: m.createdAt.toISOString(),
            })),
          })),
        },
        null,
        2,
      ),
      contentType: "application/json; charset=utf-8",
      extension: "json",
    };
  }
  return {
    body: threads.map(threadToMarkdown).join("\n---\n\n"),
    contentType: "text/markdown; charset=utf-8",
    extension: "md",
  };
}

export function exportFilename(
  threads: ExportThread[],
  extension: string,
): string {
  const stamp = new Date().toISOString().slice(0, 10);
  if (threads.length === 1) {
    const slug =
      threads[0].title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 48) || "chat";
    return `oretha-${slug}-${stamp}.${extension}`;
  }
  return `oretha-chats-${threads.length}-${stamp}.${extension}`;
}

/** Validate a client-supplied id list: strings only, deduped, capped. */
export function sanitizeIds(value: unknown, cap = 200): string[] {
  if (!Array.isArray(value)) return [];
  const ids = value.filter(
    (v): v is string => typeof v === "string" && v.length > 0 && v.length <= 64,
  );
  return [...new Set(ids)].slice(0, cap);
}
