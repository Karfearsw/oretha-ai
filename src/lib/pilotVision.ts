/* ── Oretha Pilot vision client ─────────────────────────────────────
 * One frame + instruction + UI-element hints in, one structured
 * action out. Routes: OpenAI-compatible chat completions with an
 * image part (BYOK / paid / free pool), Ollama native /api/chat with
 * images[] (Tinker local), or a deterministic mock for smoke tests.
 *
 * Frames are transient: this module never writes them anywhere.
 */

import type { ProviderConfig } from "@/lib/llmTypes";
import {
  parsePilotAction,
  type FrameContext,
  type PilotAction,
  type PilotRoute,
} from "@/lib/pilot";

export interface PilotStepInput {
  instruction: string;
  /** Recent transcript summaries, oldest first. */
  history: string[];
  frame: FrameContext;
  /** Base64 JPEG (no data: prefix). */
  frameJpegB64: string;
}

export interface PilotVisionConfig {
  route: PilotRoute;
  /** OpenAI-compatible config for byok/paid/free-pool routes. */
  provider?: ProviderConfig;
  /** Ollama base (no /v1) + vision model for tinker-ollama. */
  ollamaBaseUrl?: string;
  model: string;
}

export function pilotMockEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  // Mock vision is a test harness, never a production route.
  return env.PILOT_MOCK_VISION === "1" && env.NODE_ENV !== "production";
}

export function ollamaVisionModel(
  env: Record<string, string | undefined> = process.env,
): string {
  return env.OLLAMA_VISION_MODEL?.trim() || "qwen2.5vl:7b";
}

export function ollamaBaseUrl(
  env: Record<string, string | undefined> = process.env,
): string {
  const raw =
    env.OLLAMA_BASE_URL?.trim() ||
    env.LLM_BASE_URL?.trim() ||
    "http://localhost:11434";
  return raw.replace(/\/v1\/?$/, "").replace(/\/+$/, "");
}

const SYSTEM_PROMPT = `You are Oretha Pilot, controlling a Windows PC for its owner, one step at a time.
You receive a screenshot, the active window title, a list of visible UI elements with normalized 0-1000 bounds, the owner's instruction, and recent steps.
Reply with ONLY one JSON object for the single next action:
{"kind":"click|double_click|right_click|move|scroll|type|key|wait|done|ask","x":0-1000,"y":0-1000,"text":"...","keys":["Enter"],"scrollDy":300,"waitMs":1000,"summary":"plain-language step","risky":false}
Rules:
- Coordinates are 0-1000 across the whole screen. Prefer element centers from the list when one matches.
- One action per reply. Small, verifiable steps. Wait after actions that load or animate.
- Set "risky":true for anything that sends, submits, pays, deletes, installs, publishes, or grants access. The system pauses those for owner approval regardless.
- NEVER type passwords, PINs, one-time codes, or card numbers. If a credential is needed, use kind "ask" and tell the owner to type it.
- If the instruction is complete, kind "done". If you are stuck or unsure, kind "ask" with the question in summary.
- summary is shown to the owner: plain language, no jargon, say exactly what will happen.`;

function userPrompt(input: PilotStepInput): string {
  const elements = input.frame.elements
    .slice(0, 80)
    .map(
      (e) =>
        `- ${e.role} "${e.name}" center (${Math.round(e.x + e.w / 2)},${Math.round(e.y + e.h / 2)})${e.isPassword ? " [password field]" : ""}`,
    )
    .join("\n");
  const history = input.history.slice(-12).join("\n") || "(none yet)";
  return [
    `Instruction: ${input.instruction}`,
    `Active window: ${input.frame.activeWindowTitle || "(unknown)"}`,
    `Focused field is a password field: ${input.frame.focusedIsPassword ? "yes" : "no"}`,
    `Visible elements:\n${elements || "(none reported)"}`,
    `Recent steps:\n${history}`,
    "Reply with the single next action as JSON only.",
  ].join("\n\n");
}

export class PilotVisionError extends Error {
  code: "not_configured" | "provider_error" | "bad_action";
  constructor(code: PilotVisionError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

async function openAiCompatibleStep(
  cfg: PilotVisionConfig,
  input: PilotStepInput,
): Promise<PilotAction> {
  const provider = cfg.provider;
  if (!provider) {
    throw new PilotVisionError("not_configured", "No vision provider configured.");
  }
  const res = await fetch(`${provider.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${provider.apiKey}`,
    },
    body: JSON.stringify({
      model: cfg.model,
      temperature: 0,
      max_tokens: 400,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: [
            { type: "text", text: userPrompt(input) },
            {
              type: "image_url",
              image_url: {
                url: `data:image/jpeg;base64,${input.frameJpegB64}`,
              },
            },
          ],
        },
      ],
    }),
  });
  if (!res.ok) {
    throw new PilotVisionError(
      "provider_error",
      `Vision provider returned ${res.status}. Check the model key and that the model can see images.`,
    );
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content ?? "";
  const action = parsePilotAction(text);
  if (!action) {
    throw new PilotVisionError(
      "bad_action",
      "The model did not return a usable action. Try again or pick a stronger vision model.",
    );
  }
  return action;
}

async function ollamaStep(
  cfg: PilotVisionConfig,
  input: PilotStepInput,
): Promise<PilotAction> {
  const base = cfg.ollamaBaseUrl || ollamaBaseUrl();
  const res = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: cfg.model,
      stream: false,
      options: { temperature: 0 },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: userPrompt(input),
          images: [input.frameJpegB64],
        },
      ],
    }),
  });
  if (!res.ok) {
    throw new PilotVisionError(
      "provider_error",
      `Local model returned ${res.status}. Is Ollama running with ${cfg.model} pulled? Run: ollama pull ${cfg.model}`,
    );
  }
  const data = (await res.json()) as { message?: { content?: string } };
  const action = parsePilotAction(data.message?.content ?? "");
  if (!action) {
    throw new PilotVisionError(
      "bad_action",
      "The local model did not return a usable action. A larger vision model usually fixes this.",
    );
  }
  return action;
}

/** Deterministic mock for smoke tests: scripted by instruction keywords. */
export function mockPilotStep(input: PilotStepInput): PilotAction {
  const text = input.instruction.toLowerCase();
  const step = input.history.length;
  if (text.includes("pay") || text.includes("checkout")) {
    return {
      kind: "click", x: 820, y: 910,
      summary: "Click Pay now to complete the purchase",
    };
  }
  if (text.includes("password")) {
    return {
      kind: "type", text: "hunter2-example",
      summary: "Type the password into the sign-in form",
    };
  }
  if (text.includes("send email") || text.includes("send the email")) {
    return {
      kind: "click", x: 120, y: 940,
      summary: "Click Send to send the email",
    };
  }
  if (step >= 2) return { kind: "done", summary: "Task complete" };
  return {
    kind: "click", x: 500, y: 500,
    summary: `Mock step ${step + 1}: click the center of the window`,
  };
}

export async function pilotVisionStep(
  cfg: PilotVisionConfig,
  input: PilotStepInput,
): Promise<PilotAction> {
  switch (cfg.route) {
    case "mock":
      return mockPilotStep(input);
    case "tinker-ollama":
      return ollamaStep(cfg, input);
    default:
      return openAiCompatibleStep(cfg, input);
  }
}
