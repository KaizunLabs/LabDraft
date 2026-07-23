import { groqProvider } from "@/lib/ai/providers/groq";
import type { AiProvider, ProviderRequest, ProviderResult } from "@/lib/ai/types";

/**
 * AI Gateway — the single point every model call in the app flows through.
 *
 * Responsibilities, deliberately narrow in Phase 0.1:
 *   1. Own the provider registry and decide which provider serves a request.
 *   2. Time each call and emit one structured log line for it.
 *
 * Explicitly NOT its responsibility: retry policy, deadline budgeting, and
 * response parsing all stay in lib/ai/client.ts. Keeping routing separate
 * from retry is what lets a future phase add provider fallback (try provider
 * A, fall back to B) without disturbing retry semantics, and vice versa.
 *
 * Phase 0.1 registers exactly one provider (Groq), so `route()` always
 * resolves to it and behaviour is identical to calling Groq directly.
 */

/** Every provider the app knows how to talk to, keyed by its stable id.
 *  Additional providers get registered here in later phases; the map is the
 *  one place that changes. */
const REGISTRY: Record<string, AiProvider> = {
  [groqProvider.id]: groqProvider
};

/** The provider serving requests today. A named constant rather than an env
 *  var on purpose: Phase 0.1 adds no new configuration, and making the
 *  active provider switchable is a later phase's decision, not this one's. */
const ACTIVE_PROVIDER_ID = groqProvider.id;

/** Resolves the provider for a request. The signature takes no arguments
 *  today because routing is unconditional; later phases can widen it (per
 *  task type, per model class, health-based fallback) without any caller
 *  needing to change. */
export function route(): AiProvider {
  const provider = REGISTRY[ACTIVE_PROVIDER_ID];
  if (!provider) {
    // Unreachable while ACTIVE_PROVIDER_ID is a literal from the registry
    // itself; guards against a later phase wiring in an id that was never
    // registered, which would otherwise fail as a confusing undefined access.
    throw new Error(`[LabDraft AI] No provider registered for id "${ACTIVE_PROVIDER_ID}"`);
  }
  return provider;
}

/** Read-only view of the registered providers, for diagnostics. */
export function registeredProviderIds(): string[] {
  return Object.keys(REGISTRY);
}

/** Collapses a provider message to one greppable, bounded log field —
 *  upstream error text can be multi-line and arbitrarily long. */
function logSafe(message: string): string {
  return message.replace(/\s+/g, " ").trim().slice(0, 300);
}

/** Extra context the caller has and the gateway doesn't, carried purely so
 *  the log line can report it. */
export type GatewayCallContext = {
  /** 1-based attempt number within the caller's retry loop. */
  attempt: number;
};

/**
 * Routes one model call to the active provider, times it, and logs the
 * outcome. Returns the provider's normalized result untouched — the gateway
 * observes, it does not reinterpret.
 */
export async function complete(
  request: ProviderRequest,
  context: GatewayCallContext
): Promise<ProviderResult> {
  const provider = route();
  const model = provider.model;
  const startedAt = performance.now();

  const result = await provider.complete(request);
  const latencyMs = Math.round(performance.now() - startedAt);

  const base = `provider=${provider.id} model=${model} latency=${latencyMs}ms attempt=${context.attempt}`;

  if (result.ok) {
    // Token counts are best-effort; providers that don't report usage simply
    // omit the field rather than logging zeros that would look like real data.
    const usage = result.usage;
    const tokens =
      usage &&
      (usage.promptTokens !== undefined ||
        usage.completionTokens !== undefined ||
        usage.totalTokens !== undefined)
        ? ` tokens_prompt=${usage.promptTokens ?? "n/a"} tokens_completion=${usage.completionTokens ?? "n/a"} tokens_total=${usage.totalTokens ?? "n/a"}`
        : "";
    console.log(`[LabDraft AI] ${base} status=ok${tokens}`);
    return result;
  }

  const { kind, status, message } = result.failure;
  console.error(
    `[LabDraft AI] ${base} status=error kind=${kind} http=${status ?? "n/a"} message="${logSafe(message)}"`
  );
  return result;
}
