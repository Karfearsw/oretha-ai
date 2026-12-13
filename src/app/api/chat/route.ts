import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { buildSystemMessages } from "@/lib/systemPrompt";
import {
  llmConfiguredForUser,
  toolCallSupported,
  streamChatWithTools,
  type LlmMessage,
  type LlmToolCall,
} from "@/lib/llm";
import { executeTool, parseToolArgs } from "@/lib/tools";
import { scheduleMemoryUpdate } from "@/lib/memory";
import {
  humanMessageForCode,
  toProviderError,
  type ProviderErrorCode,
} from "@/lib/providerErrors";
import {
  completeChatUsage,
  getEntitlement,
  releaseChatUsage,
  reserveChatUsage,
  type ChatReservation,
} from "@/lib/billing";
import { PlanLimitError } from "@/lib/plans";
import { FreeTierBusyError, freePoolConfigs } from "@/lib/freePool";
import { getUserLlmSettings } from "@/lib/userLlm";

const MAX_TOOL_TURNS = 3;

/* Role for a persisted failed turn. Shown in the thread so state stays
 * honest across reloads; excluded from model history and memory. */
const ERROR_ROLE = "assistant-error";

/* POST /api/chat  { threadId, message, retry? }
 * Persists both sides, streams the reply as plain text. Tool calling
 * follows the Meta cookbook loop: on finish_reason="tool_calls", run
 * each call, append the assistant message + one `tool` message per
 * tool_call_id, and continue — max MAX_TOOL_TURNS turns.
 *
 * Model calls go through the shared layer in src/lib/llm.ts
 * (streamChatWithTools / chatComplete with override-aware chain
 * resolution) — the same layer behind POST /api/model/chat. This
 * route adds thread persistence + the tool loop on top of it.
 *
 * Plan gate (free-tier billing): one daily message is reserved before
 * anything is persisted, so a limit hit never leaves a dangling user
 * message. BYOK is unmetered. The reservation is released when the
 * provider fails before producing a reply and completed when a reply
 * lands. Free-plan calls route through the pooled free providers.
 *
 * Failure contract (2026-12-12): if the provider fails before the
 * first token, the response is JSON { error: <safe code>, message }
 * (502, or 503 when not configured) and the failed turn is persisted
 * with role "assistant-error" — never a silent stream of one generic
 * line. With { retry: true } and a trailing [user, assistant-error]
 * pair for the same text, the error turn is replaced instead of
 * duplicating the user message. */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!user.setupCompleted)
    return NextResponse.json({ error: "setup_required" }, { status: 403 });

  const userId = user.id;
  const body = (await req.json().catch(() => null)) as {
    threadId?: string;
    message?: string;
    retry?: boolean;
  } | null;
  const text = body?.message?.trim();
  if (!body?.threadId || !text)
    return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const thread = await prisma.thread.findFirst({
    where: { id: body.threadId, userId: user.id },
    select: { id: true },
  });
  if (!thread)
    return NextResponse.json({ error: "not_found" }, { status: 404 });

  // Plan gate + daily metering before anything is persisted, so a
  // limit hit never leaves a dangling user message. BYOK is unmetered.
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

  /* BYOK-aware: a user with only their own stored key can chat even
   * when no env key exists. Plan-aware: a free-plan user is served by
   * the pooled free providers. A free plan with a configured but
   * exhausted pool is NOT "not configured" — it falls through to the
   * preflight, which raises the honest free-tier-busy error. */
  const poolExhaustedCase =
    entitlement.plan === "free" && freePoolConfigs().length > 0;
  if (
    !poolExhaustedCase &&
    !(await llmConfiguredForUser(user.id, entitlement.plan))
  ) {
    await releaseChatUsage(user.id, reservation);
    const message = humanMessageForCode("not_configured");
    await persistTurn(thread.id, text, body.retry === true, {
      role: ERROR_ROLE,
      content: message,
    });
    return NextResponse.json(
      { error: "not_configured", message },
      { status: 503 },
    );
  }

  /* Persist the user turn — unless this is a retry of a failed turn,
   * in which case the user message is already there and only the
   * error turn gets replaced. */
  const isRetry = body.retry === true && (await clearFailedTurn(thread.id, text));
  if (!isRetry) {
    await prisma.message.create({
      data: { threadId: thread.id, role: "user", content: text },
    });
  }

  const history = await prisma.message.findMany({
    where: { threadId: thread.id, role: { in: ["user", "assistant"] } },
    orderBy: { createdAt: "desc" },
    take: 30,
  });
  const historyMessages: LlmMessage[] = history
    .reverse()
    .map((m) => ({
      role: m.role === "user" ? "user" : "assistant",
      content: m.content,
    }));

  const system = await buildSystemMessages(user.id);
  const llmMessages: LlmMessage[] = [...system, ...historyMessages];

  const tools = toolCallSupported()
    ? (await import("@/lib/tools")).TOOLS
    : undefined;

  const toolCtx = {
    agentName: user.agentName || "Oretha",
    ownerName: user.name,
    ownerWork: user.tagline ?? null,
  };

  /* The tool loop as a text-delta generator. Throws ProviderError
   * (already classified, body stripped) on provider failure. */
  async function* runTurns(): AsyncGenerator<string> {
    for (let turn = 0; turn <= MAX_TOOL_TURNS; turn++) {
      let turnText = "";
      let calls: LlmToolCall[] | null = null;

      for await (const ev of streamChatWithTools(llmMessages, tools, {
        userId: userId,
        plan: entitlement.plan,
      })) {
        if (ev.type === "text") {
          turnText += ev.delta;
          yield ev.delta;
        } else {
          calls = ev.calls;
        }
      }

      if (!calls || calls.length === 0) return; // plain-text answer — done

      llmMessages.push({
        role: "assistant",
        content: turnText,
        tool_calls: calls,
      });
      for (const call of calls) {
        const result = await executeTool(
          userId,
          call.name,
          parseToolArgs(call.arguments),
          toolCtx,
        );
        llmMessages.push({
          role: "tool",
          tool_call_id: call.id,
          content: result,
        });
      }
    }
  }

  const gen = runTurns();

  /* Preflight: pull the first delta before committing to a 200 stream,
   * so a dead provider (402 billing, bad key, rate limit) becomes an
   * honest JSON error the UI can act on. */
  let first: IteratorResult<string>;
  try {
    first = await gen.next();
  } catch (err) {
    await releaseChatUsage(user.id, reservation);
    if (err instanceof FreeTierBusyError) {
      console.error("[chat] free pool exhausted before first token");
      await prisma.message
        .create({
          data: { threadId: thread.id, role: ERROR_ROLE, content: err.message },
        })
        .catch((e) => console.error("[chat] error-turn persist failed:", e));
      return NextResponse.json(
        { error: err.code, message: err.message },
        { status: 429 },
      );
    }
    const code: ProviderErrorCode = toProviderError(err).code;
    console.error("[chat] provider failed before first token:", code);
    const message = humanMessageForCode(code);
    await prisma.message
      .create({
        data: { threadId: thread.id, role: ERROR_ROLE, content: message },
      })
      .catch((e) => console.error("[chat] error-turn persist failed:", e));
    return NextResponse.json(
      { error: code, message },
      { status: code === "not_configured" ? 503 : 502 },
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let full = "";
      try {
        if (!first.done && first.value) {
          full += first.value;
          controller.enqueue(encoder.encode(first.value));
        }
        for await (const delta of gen) {
          full += delta;
          controller.enqueue(encoder.encode(delta));
        }
      } catch (err) {
        const code = toProviderError(err).code;
        console.error("[chat] stream failed mid-reply:", code);
        if (!full) {
          await releaseChatUsage(user.id, reservation);
          /* Failed with nothing shown yet (e.g. tool turn) — persist
           * the failed turn and stream its message. Free-pool
           * exhaustion keeps its own honest message. */
          const message =
            err instanceof FreeTierBusyError
              ? err.message
              : humanMessageForCode(code);
          full = message;
          controller.enqueue(encoder.encode(message));
          await prisma.message
            .create({
              data: { threadId: thread.id, role: ERROR_ROLE, content: message },
            })
            .catch((e) =>
              console.error("[chat] error-turn persist failed:", e),
            );
          full = ""; // already persisted as the error turn
        }
      } finally {
        if (full.trim()) await completeChatUsage(user.id, reservation);
        controller.close();
        if (full.trim()) {
          try {
            await prisma.message.create({
              data: {
                threadId: thread.id,
                role: "assistant",
                content: full,
              },
            });
            await prisma.thread.update({
              where: { id: thread.id },
              data: { updatedAt: new Date() },
            });
            scheduleMemoryUpdate(userId, [
              { role: "user", content: text },
              { role: "assistant", content: full },
            ]);
          } catch (err) {
            console.error("[chat] post-stream persistence failed:", err);
          }
        } else {
          await prisma.thread
            .update({
              where: { id: thread.id },
              data: { updatedAt: new Date() },
            })
            .catch(() => {});
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      "x-vercel-ai-ui-stream": "v1",
    },
  });
}

/**
 * If the thread ends with [user(text), assistant-error], delete the
 * error turn and return true — the caller then re-runs without
 * duplicating the user message.
 */
async function clearFailedTurn(threadId: string, text: string): Promise<boolean> {
  const last = await prisma.message.findMany({
    where: { threadId },
    orderBy: { createdAt: "desc" },
    take: 2,
  });
  if (
    last.length === 2 &&
    last[0].role === ERROR_ROLE &&
    last[1].role === "user" &&
    last[1].content === text
  ) {
    await prisma.message.delete({ where: { id: last[0].id } });
    return true;
  }
  return false;
}

/** Persist user + reply turns together (not-configured path). */
async function persistTurn(
  threadId: string,
  text: string,
  retry: boolean,
  reply: { role: string; content: string },
) {
  try {
    const isRetry = retry && (await clearFailedTurn(threadId, text));
    if (!isRetry) {
      await prisma.message.create({
        data: { threadId, role: "user", content: text },
      });
    }
    await prisma.message.create({
      data: { threadId, role: reply.role, content: reply.content },
    });
    await prisma.thread.update({
      where: { id: threadId },
      data: { updatedAt: new Date() },
    });
  } catch (err) {
    console.error("[chat] turn persist failed:", err);
  }
}
