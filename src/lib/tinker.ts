/* ── Tinker Local mode ─────────────────────────────────────────────
 * Tinker is the self-hosted Docker package: the app, its SQLite
 * database, and the Ollama model all run on the owner's computer.
 * The flag is additive — with ORETHA_TINKER unset (cloud/Vercel),
 * every helper here reports disabled and no behavior changes.
 */

export function isTinkerMode(): boolean {
  return process.env.ORETHA_TINKER === "1";
}

export interface TinkerStatus {
  enabled: boolean;
  /** True when the configured server model points at Ollama. */
  localModel: boolean;
  provider: string | null;
  model: string | null;
}

export function tinkerStatus(): TinkerStatus {
  const enabled = isTinkerMode();
  const provider = (process.env.LLM_PROVIDER ?? "").trim().toLowerCase() || null;
  return {
    enabled,
    localModel: enabled && provider === "ollama",
    provider: enabled ? provider : null,
    model: enabled ? (process.env.LLM_MODEL?.trim() || null) : null,
  };
}
