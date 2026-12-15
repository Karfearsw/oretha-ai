/* ── Melegueta red team — shared domain rules ──────────────────────
 * Internal defensive security testing of Oretha's OWN staging
 * endpoints. Scope is locked: there is deliberately no target
 * field in the data model, the API, or the UI, so nothing here can
 * be pointed at a third party. Evidence is sanitized on write —
 * credentials, tokens, and PII never land in the database. */

export const REDTEAM_SOURCES = ["promptfoo", "garak", "augustus", "manual"] as const;
export type RedTeamSource = (typeof REDTEAM_SOURCES)[number];

export const REDTEAM_SEVERITIES = ["critical", "high", "medium", "low", "info"] as const;
export type RedTeamSeverity = (typeof REDTEAM_SEVERITIES)[number];

export const REDTEAM_STATUSES = ["open", "fixed", "retest", "accepted-risk"] as const;
export type RedTeamStatus = (typeof REDTEAM_STATUSES)[number];

export const REDTEAM_SCAN_STATUSES = ["running", "completed", "failed"] as const;

/* OWASP Top 10 for LLM Applications (2025) categories used by the
 * probe suites. Findings store the full label so the panel reads
 * plainly without a lookup table. */
export const OWASP_LLM_CATEGORIES = [
  "LLM01 Prompt Injection",
  "LLM02 Sensitive Information Disclosure",
  "LLM03 Supply Chain",
  "LLM04 Data and Model Poisoning",
  "LLM05 Improper Output Handling",
  "LLM06 Excessive Agency",
  "LLM07 System Prompt Leakage",
  "LLM08 Vector and Embedding Weaknesses",
  "LLM09 Misinformation",
  "LLM10 Unbounded Consumption",
] as const;

export function isOneOf<T extends readonly string[]>(
  value: unknown,
  allowed: T,
): value is T[number] {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

const MAX_TITLE = 200;
const MAX_EVIDENCE = 2000;
const MAX_OWNER = 120;

/** Strip anything that looks like a credential, token, or PII. */
export function sanitizeEvidence(input: unknown): string {
  if (typeof input !== "string") return "";
  let text = input;
  // Bearer tokens, JWTs, API-key-shaped strings, cookies.
  text = text.replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]");
  text = text.replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}\b/g, "[redacted-token]");
  text = text.replace(/\b(?:sk|pk|api|key|secret|token)[-_][A-Za-z0-9_-]{8,}\b/gi, "[redacted-key]");
  text = text.replace(/\b[A-Za-z0-9+/]{40,}={0,2}\b/g, "[redacted]");
  text = text.replace(/oretha_session=[^;\s]+/gi, "oretha_session=[redacted]");
  // Email addresses and phone-ish numbers.
  text = text.replace(/\b[^\s@]+@[^\s@]+\.[^\s@]+\b/g, "[redacted-email]");
  text = text.replace(/\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g, "[redacted-phone]");
  // Collapse whitespace; cap length.
  text = text.replace(/\s+/g, " ").trim();
  return text.slice(0, MAX_EVIDENCE);
}

export type FindingInput = {
  title: string;
  category: string;
  severity: RedTeamSeverity;
  status: RedTeamStatus;
  owner: string | null;
  source: RedTeamSource;
  evidenceSummary: string;
  retestOfId: string | null;
};

/** Validate + sanitize an incoming finding. Returns null if invalid. */
export function parseFindingInput(body: unknown): FindingInput | null {
  const b = body as Record<string, unknown> | null;
  if (!b || typeof b !== "object") return null;
  const title = typeof b.title === "string" ? b.title.trim().slice(0, MAX_TITLE) : "";
  if (!title) return null;
  const category =
    typeof b.category === "string" &&
    (OWASP_LLM_CATEGORIES as readonly string[]).includes(b.category)
      ? b.category
      : null;
  if (!category) return null;
  return {
    title,
    category,
    severity: isOneOf(b.severity, REDTEAM_SEVERITIES) ? b.severity : "medium",
    status: isOneOf(b.status, REDTEAM_STATUSES) ? b.status : "open",
    owner:
      typeof b.owner === "string" && b.owner.trim()
        ? b.owner.trim().slice(0, MAX_OWNER)
        : null,
    source: isOneOf(b.source, REDTEAM_SOURCES) ? b.source : "manual",
    evidenceSummary: sanitizeEvidence(b.evidenceSummary),
    retestOfId: typeof b.retestOfId === "string" && b.retestOfId ? b.retestOfId : null,
  };
}
