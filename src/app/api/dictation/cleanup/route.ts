import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { chatComplete } from "@/lib/llm";
import { HUMAN_ERROR_MESSAGE, ProviderError } from "@/lib/providerErrors";
import {
  buildCleanupSystemPrompt,
  buildCleanupUserMessage,
  DEFAULT_VOCABULARY,
  type CleanupMode,
} from "@/lib/dictation";

/* POST /api/dictation/cleanup — Koloqua's optional stage-3 AI cleanup.
 *
 * The free tool never depends on this route: dictation + rule
 * formatting run client-side with no account. Cleanup is signed-in
 * polish that rides the existing model plug (chatComplete): the
 * user's BYOK key is primary, server env keys are fallback — so it
 * lights up whenever either is funded, and fails soft with a human
 * message when neither is. No key is ever accepted in the body.
 *
 * Body: { text, mode?, vocabulary? }
 *   text: stage-2 formatted dictation (max 8000 chars)
 *   mode: prompt | message | email | note (default prompt)
 *   vocabulary: the user's dictionary terms (max 100, strings only)
 */

const MODES = new Set<CleanupMode>(["prompt", "message", "email", "note"]);
const MAX_TEXT_CHARS = 8000;
const MAX_VOCABULARY = 100;

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!user.setupCompleted)
    return NextResponse.json({ error: "setup_required" }, { status: 403 });

  const body = (await req.json().catch(() => null)) as {
    text?: unknown;
    mode?: unknown;
    vocabulary?: unknown;
  } | null;
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text || text.length > MAX_TEXT_CHARS)
    return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const mode: CleanupMode = MODES.has(body?.mode as CleanupMode)
    ? (body?.mode as CleanupMode)
    : "prompt";
  const vocabulary =
    Array.isArray(body?.vocabulary) &&
    body.vocabulary.every((v) => typeof v === "string" && v.length <= 80)
      ? (body.vocabulary as string[]).slice(0, MAX_VOCABULARY)
      : DEFAULT_VOCABULARY;

  try {
    const cleaned = await chatComplete(
      [
        { role: "system", content: buildCleanupSystemPrompt(mode, vocabulary) },
        { role: "user", content: buildCleanupUserMessage(text) },
      ],
      { userId: user.id, maxTokens: 2048, temperature: 0.2, skipSafetyFloor: true },
    );
    if (!cleaned)
      return NextResponse.json(
        { error: "provider_error", message: HUMAN_ERROR_MESSAGE },
        { status: 502 },
      );
    return NextResponse.json({ text: cleaned });
  } catch (err) {
    console.error("[dictation/cleanup] completion failed:", err);
    if (err instanceof Error && err.message === "LLM_NOT_CONFIGURED") {
      return NextResponse.json(
        {
          error: "llm_not_configured",
          message:
            "AI cleanup isn't connected yet — add your own model key in Settings, or copy the formatted text as-is.",
        },
        { status: 503 },
      );
    }
    if (err instanceof ProviderError && err.code === "not_configured") {
      return NextResponse.json(
        {
          error: "llm_not_configured",
          message:
            "AI cleanup isn't connected yet — add your own model key in Settings, or copy the formatted text as-is.",
        },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: "provider_error", message: HUMAN_ERROR_MESSAGE },
      { status: 502 },
    );
  }
}
