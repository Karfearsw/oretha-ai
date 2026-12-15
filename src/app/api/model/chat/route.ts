import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  chatComplete,
  llmConfigured,
  resolveModelConfig,
  streamChatWithTools,
  type LlmMessage,
} from "@/lib/llm";
import { PROVIDER_DEFAULTS } from "@/lib/llmTypes";
import { HUMAN_ERROR_MESSAGE, ProviderError } from "@/lib/providerErrors";
import {
  completeChatUsage,
  getEntitlement,
  releaseChatUsage,
  reserveChatUsage,
  type ChatReservation,
} from "@/lib/billing";
import { PlanLimitError } from "@/lib/plans";
import { FreeTierBusyError } from "@/lib/freePool";
import { getUserLlmSettings } from "@/lib/userLlm";

/* POST /api/model/chat — the ONE OpenAI-compatible model interface
 * (RDP model layer). Every caller in the app goes through this route
 * or the shared functions behind it (chatComplete / streamChatWithTools
 * in src/lib/llm.ts); /api/chat is the same layer plus its thread
 * persistence and tool loop.
 *
 * Body: { messages, model?, provider?, stream? }
 *   messages: [{ role: "system" | "user" | "assistant" | "tool", content }]
 *   provider/model: optional override — the provider must have a key
 *     in the chain (the user's BYOK key or a server env key), else
 *     400 provider_unavailable. No key is ever accepted in the body.
 *   stream: true → OpenAI-style SSE chunks + `data: [DONE]`.
 * Text only — no tool calling here; tools live in /api/chat's loop.
 * The raw provider body never leaves this route (RDP R0.2). */

type IncomingMessage = {
  role?: unknown;
  content?: unknown;
  tool_call_id?: unknown;
  tool_calls?: unknown;
};

const ROLES = new Set(["system", "user", "assistant", "tool"]);

function parseMessages(body: unknown): LlmMessage[] | null {
  const b = body as { messages?: unknown } | null;
  if (!b || !Array.isArray(b.messages) || b.messages.length === 0) return null;
  const out: LlmMessage[] = [];
  for (const m of b.messages as IncomingMessage[]) {
    if (!m || typeof m !== "object") return null;
    if (!ROLES.has(String(m.role))) return null;
    if (typeof m.content !== "string") return null;
    const msg: LlmMessage = {
      role: m.role as LlmMessage["role"],
      content: m.content,
    };
    if (typeof m.tool_call_id === "string") msg.tool_call_id = m.tool_call_id;
    if (Array.isArray(m.tool_calls)) {
      msg.tool_calls = m.tool_calls as LlmMessage["tool_calls"];
    }
    out.push(msg);
  }
  return out;
}

function errorStatus(err: unknown): { status: number; body: Record<string, string> } {
  if (err instanceof Error && err.message === "PROVIDER_UNAVAILABLE") {
    return {
      status: 400,
      body: {
        error: "provider_unavailable",
        message: "That provider has no key saved — add it in Settings or pick another provider.",
      },
    };
  }
  if (err instanceof FreeTierBusyError) {
    return { status: 429, body: { error: err.code, message: err.message } };
  }
  if (err instanceof ProviderError && err.code === "not_configured") {
    return { status: 503, body: { error: "llm_not_configured" } };
  }
  return { status: 502, body: { error: "provider_error", message: HUMAN_ERROR_MESSAGE } };
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!user.setupCompleted)
    return NextResponse.json({ error: "setup_required" }, { status: 403 });
  if (!llmConfigured())
    return NextResponse.json({ error: "llm_not_configured" }, { status: 503 });

  const body = await req.json().catch(() => null);
  const messages = parseMessages(body);
  if (!messages)
    return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const b = body as { model?: unknown; provider?: unknown; stream?: unknown };
  const provider =
    typeof b.provider === "string" && b.provider.trim()
      ? b.provider.trim().toLowerCase()
      : undefined;
  const model =
    typeof b.model === "string" && b.model.trim() ? b.model.trim() : undefined;
  const stream = b.stream === true;

  if (provider && !(provider in PROVIDER_DEFAULTS))
    return NextResponse.json({ error: "unknown_provider" }, { status: 400 });

  // Plan gate + daily metering (BYOK unmetered).
  const entitlement = await getEntitlement(user.id);
  const llmSettings = await getUserLlmSettings(user.id).catch(() => null);
  let reservation: ChatReservation;
  try {
    reservation = await reserveChatUsage(user.id, {
      hasByok: Boolean(llmSettings?.hasKey),
    });
  } catch (err) {
    if (err instanceof PlanLimitError) {
      return NextResponse.json(
        { error: err.code, message: err.message, plan: err.plan, limit: err.limit },
        { status: 429 },
      );
    }
    throw err;
  }

  // Resolve up front: surfaces provider_unavailable as a clean 400
  // before any streaming starts, and names the model that will serve.
  let serving: { provider: string; model: string };
  try {
    const cfg = await resolveModelConfig(user.id, { provider, model }, entitlement.plan);
    if (!cfg) {
      await releaseChatUsage(user.id, reservation);
      if (entitlement.plan === "free") {
        const busy = new FreeTierBusyError();
        return NextResponse.json(
          { error: busy.code, message: busy.message },
          { status: 429 },
        );
      }
      return NextResponse.json({ error: "llm_not_configured" }, { status: 503 });
    }
    serving = { provider: cfg.provider, model: cfg.model };
  } catch (err) {
    await releaseChatUsage(user.id, reservation);
    const { status, body: errBody } = errorStatus(err);
    return NextResponse.json(errBody, { status });
  }

  const completionId = `chatcmpl-${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  const created = Math.floor(Date.now() / 1000);

  if (!stream) {
    try {
      const text = await chatComplete(messages, {
        userId: user.id,
        provider,
        model,
        plan: entitlement.plan,
      });
      await completeChatUsage(user.id, reservation);
      return NextResponse.json({
        id: completionId,
        object: "chat.completion",
        created,
        model: serving.model,
        choices: [
          {
            index: 0,
            message: { role: "assistant", content: text },
            finish_reason: "stop",
          },
        ],
        usage: null,
      });
    } catch (err) {
      await releaseChatUsage(user.id, reservation);
      console.error("[model/chat] completion failed:", err);
      const { status, body: errBody } = errorStatus(err);
      return NextResponse.json(errBody, { status });
    }
  }

  const encoder = new TextEncoder();
  const streamBody = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (payload: unknown) =>
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(payload)}\n\n`),
        );
      let streamed = false;
      try {
        for await (const ev of streamChatWithTools(messages, undefined, {
          userId: user.id,
          provider,
          model,
          plan: entitlement.plan,
        })) {
          streamed = true;
          if (ev.type !== "text") continue; // no tools on this route
          send({
            id: completionId,
            object: "chat.completion.chunk",
            created,
            model: serving.model,
            choices: [
              { index: 0, delta: { content: ev.delta }, finish_reason: null },
            ],
          });
        }
        send({
          id: completionId,
          object: "chat.completion.chunk",
          created,
          model: serving.model,
          choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
        });
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        await completeChatUsage(user.id, reservation);
      } catch (err) {
        if (!streamed) await releaseChatUsage(user.id, reservation);
        console.error("[model/chat] stream failed:", err);
        // Provider detail stays server-side; the client gets the one
        // human message, as an SSE error frame, then the stream ends.
        send({
          error: {
            message:
              err instanceof FreeTierBusyError
                ? err.message
                : HUMAN_ERROR_MESSAGE,
            type: "provider_error",
          },
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(streamBody, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store",
      connection: "keep-alive",
    },
  });
}
