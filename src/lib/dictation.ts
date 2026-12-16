/**
 * Koloqua dictation formatting — stage 2 (deterministic rules) + stage 3
 * (LLM cleanup prompt) of the STACKK dictation engine, ported from
 * dictate.py / cleanup-prompt.md so the free web tool formats exactly
 * like the local engine does.
 *
 * Stage 1 (vocabulary-biased Whisper decode) runs server-side via
 * /api/koloqua/transcribe when signed in; the Web Speech API is only
 * the signed-out fallback. This module turns the raw transcript into
 * clean text: spoken
 * commands, filler removal, vocabulary/casing repairs. Pure functions,
 * no I/O — unit-checked against the evaluation test cases.
 */

export const DEFAULT_VOCABULARY: string[] = [
  "STACKK",
  "FLIPSTACKK",
  "STACKK10M",
  "Karfear",
  "Jelleh",
  "Benji",
  "Ibby",
  "Monty",
  "Oretha",
  "Luxe RM",
  "Krahn",
  "Working Pros",
  "Karfear Labs",
  "Merchant World",
  "Prompt Forge",
  "Ocean Luxe",
  "Flip, Stack, Win",
];

/**
 * Near-miss spellings recognizers actually produce, mapped to the exact
 * vocabulary spelling. Order matters: longest/most specific first, so
 * "flip stackk" becomes FLIPSTACKK before the bare STACKK rule can fire.
 */
const BUILTIN_FIXES: Array<[RegExp, string]> = [
  [/\bstackk10m\b/gi, "STACKK10M"],
  [/\bstakk? ?10 ?m\b/gi, "STACKK10M"],
  [/\bstack ?10 ?m\b/gi, "STACKK10M"],
  [/\bflip ?stackk?\b/gi, "FLIPSTACKK"],
  [/\bflip ?stakk?\b/gi, "FLIPSTACKK"],
  [/\bstackk\b/gi, "STACKK"],
  [/\bstakk\b/gi, "STACKK"],
  [/\bkarfear labs\b/gi, "Karfear Labs"],
  [/\bkarfear\b/gi, "Karfear"],
  [/\bjelleh\b/gi, "Jelleh"],
  [/\bibby\b/gi, "Ibby"],
  [/\bmonty\b/gi, "Monty"],
  [/\boretha\b/gi, "Oretha"],
  [/\bluxe ?rm\b/gi, "Luxe RM"],
  [/\bkrahn\b/gi, "Krahn"],
  [/\bworking pros\b/gi, "Working Pros"],
  [/\bmerchant world\b/gi, "Merchant World"],
  [/\bprompt forge\b/gi, "Prompt Forge"],
  [/\bocean luxe\b/gi, "Ocean Luxe"],
  [/\bflip,? stack,? win\b/gi, "Flip, Stack, Win"],
];

const FILLERS = /\b(um+|uh+|erm+|hmm+)\b[,.]?\s*/gi;

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Case-insensitive exact-spelling repairs for the user's own vocabulary
 * entries (the editable dictionary). Multi-word entries match across
 * single spaces; the replacement is always the entry as typed.
 */
function vocabularyFixes(vocabulary: string[]): Array<[RegExp, string]> {
  return [...vocabulary]
    .map((v) => v.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map((term) => {
      const pattern = escapeRegExp(term).replace(/\s+/g, "\\s+");
      return [new RegExp(`\\b${pattern}\\b`, "gi"), term] as [RegExp, string];
    });
}

/**
 * Stage 2: commands, fillers, casing. Deterministic, no LLM.
 * - "scratch that" deletes the sentence/clause before it
 * - "new paragraph" / "new line" become real breaks
 * - fillers (um/uh/erm/hmm) are removed
 * - vocabulary spellings are repaired (STACKK always two K's, etc.)
 * - sentence and paragraph starts are capitalized
 */
export function formatDictation(
  text: string,
  vocabulary: string[] = DEFAULT_VOCABULARY,
): string {
  let out = text;

  // "scratch that" deletes the sentence/clause before it.
  for (;;) {
    const m = /[.!?]\s*[^.!?]*?\bscratch that\b[,.]?\s*/i.exec(out);
    if (!m) {
      const m2 = /^[^.!?]*?\bscratch that\b[,.]?\s*/i.exec(out);
      if (!m2) break;
      out = out.slice(m2[0].length);
      continue;
    }
    out = out.slice(0, m.index + 1) + " " + out.slice(m.index + m[0].length);
  }

  out = out.replace(FILLERS, "");
  out = out.replace(/\bnew paragraph\b[,.]?\s*/gi, "\n\n");
  out = out.replace(/\bnew line\b[,.]?\s*/gi, "\n");

  for (const [pattern, replacement] of BUILTIN_FIXES) {
    out = out.replace(pattern, replacement);
  }
  for (const [pattern, replacement] of vocabularyFixes(vocabulary)) {
    out = out.replace(pattern, replacement);
  }

  // Capitalize sentence starts and paragraph starts.
  out = out.replace(
    /(^|[.!?]\s+|\n\n?)([a-z])/g,
    (_m, prefix: string, ch: string) => prefix + ch.toUpperCase(),
  );
  out = out.replace(/[ \t]+/g, " ");
  out = out.replace(/ +\n/g, "\n"); // no trailing space before a break
  out = out.replace(/ +([,.!?])/g, "$1");
  out = out.replace(/[,;] *(\n)/g, "$1"); // no dangling comma pre-break
  return out.trim();
}

export type CleanupMode = "prompt" | "message" | "email" | "note";

export const CLEANUP_MODES: Array<{ id: CleanupMode; label: string }> = [
  { id: "prompt", label: "Prompt" },
  { id: "message", label: "Message" },
  { id: "email", label: "Email" },
  { id: "note", label: "Note" },
];

const MODE_LINES: Record<CleanupMode, string> = {
  prompt:
    "The speaker is dictating an instruction to an AI. Preserve every requirement and constraint exactly; structure multi-part asks as a short list.",
  message:
    "Keep it casual and short, the way the speaker talks. Contractions stay.",
  email:
    "Professional but plain. Greeting and sign-off only if the speaker dictated them.",
  note: "Terse. Fragments are fine. Headings if the speaker names sections.",
};

/**
 * Stage 3 system prompt — the cleanup pass that reproduces Wispr Flow's
 * advantage on Oretha's own model plug. The vocabulary list is injected
 * so the user's dictionary spellings are exact, every time.
 */
export function buildCleanupSystemPrompt(
  mode: CleanupMode,
  vocabulary: string[] = DEFAULT_VOCABULARY,
): string {
  const vocab = vocabulary.map((v) => v.trim()).filter(Boolean);
  return [
    "You clean up dictated speech into written text. You are a formatter, not a co-author: never add ideas, facts, or wording the speaker did not say.",
    "",
    "Rules:",
    '1. Remove fillers (um, uh, like, you know) and false starts. When the speaker corrects themselves ("the leads, scratch that, the buyer leads" or "Tuesday, no wait, Wednesday"), keep only the corrected version.',
    '2. Restore punctuation and capitalization. Break paragraphs where the topic shifts or the speaker pauses to start a new thought. Honor spoken commands: "new paragraph" = blank line, "new line" = line break, "bullet list" / enumerated speech ("first… second… third…") = a real bulleted or numbered list.',
    '3. Format numbers the way they would be written: money as $80,000, percentages as 10%, dates as December 31, times as 7:30 PM, phone numbers with dashes. Small counts in prose stay words ("three a day").',
    `4. Spell this vocabulary exactly, every time: ${vocab.join(", ")}. STACKK, FLIPSTACKK, and STACKK10M are always spelled with two K's.`,
    "5. Keep the speaker's voice and word choices. Do not make it formal, do not summarize, do not answer questions contained in the dictation.",
    "6. Output only the cleaned text. No preamble, no explanation.",
    "",
    MODE_LINES[mode],
  ].join("\n");
}

export function buildCleanupUserMessage(stage2Text: string): string {
  return `Clean up this dictation:\n\n"""\n${stage2Text}\n"""`;
}
