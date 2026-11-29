/* ── Provider billing health probe (Epic 0 / R0.4) ────────────────────
 * Cheap, read-only check that the provider keys can still bill.
 * OpenAI-compatible providers answer GET {baseUrl}/models with
 * no completion cost. Anthropic has no list endpoint, so it reports
 * probe: "unsupported" instead of spending a completion on a probe.
 *
 * Probes cover server-side env keys AND, when a userId is passed, the
 * signed-in user's own BYOK key (same GET {baseUrl}/models, same
 * status mapping, key never returned). A billing failure on a USER key
 * is reported, never paged — the operator alert fires for server keys
 * only, because only those are the operator's to fix.
 *
 * A probe that finds billing trouble on a server key pages the
 * operator (same path as a real-traffic 402). Probing is explicit:
 * the caller asks for it.
 */

import { envProviderConfigs, type ProviderConfig } from "@/lib/llm";
import { userProviderConfig } from "@/lib/userLlm";
import { mapProviderError } from "@/lib/providerErrors";
import { notifyOperator } from "@/lib/operatorAlert";

export type ProbeStatus =
  | "ok"
  | "billing"
  | "invalid_key"
  | "unavailable"
  | "unknown"
  | "unsupported";

export interface ProviderProbe {
  provider: string;
  model: string;
  source: "server" | "user";
  status: ProbeStatus;
  code: string | null;
  checkedAt: string;
}

/** Probe one key. Server probes page the operator on billing trouble; user probes never do. */
async function probeOne(
  cfg: ProviderConfig,
  source: "server" | "user",
): Promise<ProviderProbe> {
  const checkedAt = new Date().toISOString();
  if (cfg.provider === "anthropic") {
    return {
      provider: cfg.provider,
      model: cfg.model,
      source,
      status: "unsupported",
      code: null,
      checkedAt,
    };
  }

  try {
    const res = await fetch(`${cfg.baseUrl}/models`, {
      headers: { authorization: `Bearer ${cfg.apiKey}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) {
      return { provider: cfg.provider, model: cfg.model, source, status: "ok", code: null, checkedAt };
    }
    const body = await res.text().catch(() => "");
    const pe = mapProviderError(cfg.provider, res.status, body);
    const status: ProbeStatus =
      pe.code === "billing"
        ? "billing"
        : pe.code === "invalid_key"
          ? "invalid_key"
          : pe.code === "rate_limited"
            ? "unavailable"
            : pe.code === "timeout"
              ? "unavailable"
              : "unknown";
    const result: ProviderProbe = {
      provider: cfg.provider,
      model: cfg.model,
      source,
      status,
      code: pe.code,
      checkedAt,
    };

    if (status === "billing" && source === "server") {
      await notifyOperator({
        code: "billing",
        title: "Provider billing check failed (402)",
        detail:
          `Health probe: ${cfg.provider} (${cfg.model}) returned HTTP ${res.status} (billing). ` +
          "Chat and workflow runs will fail until billing is fixed — see RDP Epic 0.",
      });
    }
    return result;
  } catch {
    return {
      provider: cfg.provider,
      model: cfg.model,
      source,
      status: "unavailable",
      code: "timeout",
      checkedAt,
    };
  }
}

/**
 * Probe every server-side (env) provider key, plus the signed-in
 * user's BYOK key when a userId is given and one is stored.
 */
export async function probeProviderBilling(
  userId?: string | null,
): Promise<ProviderProbe[]> {
  const results: ProviderProbe[] = [];

  for (const cfg of envProviderConfigs()) {
    results.push(await probeOne(cfg, "server"));
  }

  if (userId) {
    const userCfg = await userProviderConfig(userId).catch(() => null);
    if (userCfg) results.push(await probeOne(userCfg, "user"));
  }

  return results;
}
