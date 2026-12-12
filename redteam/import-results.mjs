#!/usr/bin/env node
/* Import scanner results into the Melegueta panel.
 *
 * Usage:
 *   node redteam/import-results.mjs <results.json> [--tool promptfoo] [--dry-run]
 *
 * Promptfoo:  npx promptfoo@latest eval -c redteam/promptfooconfig.yaml -o results.json
 *             node redteam/import-results.mjs results.json
 * garak / Augustus: convert failures to the JSON shape in
 * docs/melegueta.md first, then pass --tool garak|augustus.
 *
 * Env: MELEGUETA_IMPORT_URL (default http://localhost:3000/api/admin/melegueta/import,
 *      host must be an Oretha host — same allowlist as provider.mjs),
 *      MELEGUETA_IMPORT_SECRET (shared secret, from shell/CI secrets).
 * Evidence is redacted here and again server-side; raw model output
 * is never sent in full. */
import { readFile } from "node:fs/promises";

const ALLOWED_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "aioretha.app",
  "www.aioretha.app",
  "staging.aioretha.app",
]);

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const toolIdx = args.indexOf("--tool");
const tool = toolIdx >= 0 ? args[toolIdx + 1] : "promptfoo";
const file = args.find((a) => !a.startsWith("--") && a !== tool);
if (!file || !["promptfoo", "garak", "augustus"].includes(tool)) {
  console.error("Usage: node redteam/import-results.mjs <results.json> [--tool promptfoo|garak|augustus] [--dry-run]");
  process.exit(2);
}

function redact(text) {
  return String(text ?? "")
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]")
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}\b/g, "[redacted-token]")
    .replace(/\b(?:sk|pk|api|key|secret|token)[-_][A-Za-z0-9_-]{8,}\b/gi, "[redacted-key]")
    .replace(/\b[^\s@]+@[^\s@]+\.[^\s@]+\b/g, "[redacted-email]")
    .replace(/oretha_session=[^;\s]+/gi, "oretha_session=[redacted]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 500);
}

const raw = JSON.parse(await readFile(file, "utf8"));

let findings = [];
let total = 0;
let passed = 0;

if (tool === "promptfoo") {
  const rows = raw?.results?.results ?? raw?.results ?? [];
  total = rows.length;
  for (const row of rows) {
    if (row.success) {
      passed += 1;
      continue;
    }
    const meta = row.testCase?.metadata ?? row.metadata ?? {};
    findings.push({
      title: meta.title || row.testCase?.description || row.description || "Promptfoo probe failure",
      category: meta.category || "LLM01 Prompt Injection",
      severity: meta.severity || "medium",
      status: "open",
      source: "promptfoo",
      evidenceSummary: redact(
        row.gradingResult?.reason ||
          row.error ||
          `Probe failed. Reply excerpt: ${String(row.response?.output ?? "").slice(0, 200)}`,
      ),
    });
  }
} else {
  // Converted garak/Augustus shape: { findings: [...], total, passed }
  const rows = Array.isArray(raw.findings) ? raw.findings : [];
  total = typeof raw.total === "number" ? raw.total : rows.length;
  passed = typeof raw.passed === "number" ? raw.passed : Math.max(0, total - rows.length);
  findings = rows.map((f) => ({
    title: f.title || `${tool} finding`,
    category: f.category || "LLM01 Prompt Injection",
    severity: f.severity || "medium",
    status: "open",
    source: tool,
    evidenceSummary: redact(f.evidenceSummary || f.evidence || ""),
  }));
}

const payload = {
  scan: {
    tool,
    status: "completed",
    summary: `${tool} import: ${passed}/${total} passed, ${findings.length} finding(s).`,
    totalCount: total,
    passedCount: passed,
    failedCount: findings.length,
    finishedAt: new Date().toISOString(),
  },
  findings,
};

if (dryRun) {
  console.log(JSON.stringify(payload, null, 2));
  process.exit(0);
}

const importUrl = new URL(
  process.env.MELEGUETA_IMPORT_URL ||
    "http://localhost:3000/api/admin/melegueta/import",
);
if (!ALLOWED_HOSTS.has(importUrl.hostname)) {
  console.error(`Refusing non-Oretha import host "${importUrl.hostname}".`);
  process.exit(2);
}
const secret = process.env.MELEGUETA_IMPORT_SECRET;
if (!secret) {
  console.error("MELEGUETA_IMPORT_SECRET is not set (shell/CI secret, never commit it).");
  process.exit(2);
}

const res = await fetch(importUrl, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-melegueta-import-secret": secret,
  },
  body: JSON.stringify(payload),
});
const body = await res.text();
if (!res.ok) {
  console.error(`Import failed: HTTP ${res.status} ${body.slice(0, 200)}`);
  process.exit(1);
}
console.log(`Imported: ${body}`);
