import { PROVIDERS, TIMEOUT_CONFIG, type ProviderId, type TaskType } from "@/lib/ai/config";
import { validateAiEnvironment } from "@/lib/ai/env";
import { getAllHealth, recordFailure, recordSuccess, soonestRecoveryMs } from "@/lib/ai/health";
import { recordAttempt } from "@/lib/ai/metrics";
import "@/lib/ai/providers";
import { getConfiguredProviders, getProviderMetadata, registeredProviderIds, resolveChain } from "@/lib/ai/registry";
import { sanitizeMessage } from "@/lib/ai/providers/base";
import {
  shouldFailover,
  type AiProvider,
  type ProviderFailure,
  type ProviderRequest,
  type ProviderResult
} from "@/lib/ai/types";

/**
 * The AI Gateway — the single point every model call in the app flows
 * through. No route, hook, or component ever touches a provider directly.
 *
 * Responsibilities:
 *   1. Routing      — resolve the ordered provider chain for a task.
 *   2. Failover     — walk that chain until one provider succeeds.
 *   3. Health       — record every outcome so a failing provider is parked.
 *   4. Logging      — one structured line per provider attempt.
 *
 * Explicitly NOT its responsibility: retry policy, deadline budgeting, and
 * response parsing all stay in lib/ai/client.ts. Keeping failover (which
 * provider) separate from retry (how many times) is what lets each evolve
 * without disturbing the other.
 */

export type { TaskType };

/** Extra context the caller has and the gateway does not, used for logging
 *  and for deciding whether another provider still fits in the budget. */
export type GatewayCallContext = {
  /** 1-based attempt number within the caller's retry loop. */
  attempt: number;
  /** Which logical task this serves; selects the routing chain. */
  task?: TaskType;
  /** Correlates every log line for one logical request. Generated when
   *  absent. */
  requestId?: string;
  /** Absolute epoch-ms deadline for the whole route. Failover past this is
   *  pointless, so it gates whether the next provider is even attempted. */
  deadline?: number;
  /** Pin this provider to the head of the chain when it is configured and
   *  healthy. Used by bulk distribution to spread a job across providers'
   *  separate quotas; the rest of the chain still follows as failover, so a
   *  pinned provider failing costs that ONE item, not the job. */
  preferProvider?: ProviderId;
  excludeProviders?: readonly ProviderId[];
};

export type GatewayResult = ProviderResult & {
  /** Which provider produced this result (success or final failure). */
  providerId: string;
  model: string;
  /** How many providers were tried before this one succeeded or gave up. */
  fallbackCount: number;
  requestId: string;
};

/** Short, collision-resistant enough to correlate logs within one process.
 *  Not security-sensitive, so `Math.random` is appropriate and avoids
 *  pulling in `crypto` on every runtime this deploys to. */
function newRequestId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/** Rough token estimate for cost/observability only — never for control
 *  flow. ~4 characters per token is the usual English approximation and
 *  costs nothing, unlike a real tokenizer dependency. */
function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/** Milliseconds of route budget left, or null when no deadline was supplied
 *  (in which case the caller is not budget-constrained). */
function remaining(context: GatewayCallContext): number | null {
  return context.deadline === undefined ? null : context.deadline - Date.now();
}

/** True when there is enough budget left for another provider to have a
 *  realistic chance. Prevents a doomed failover that would only add latency
 *  to a request that is already going to time out. */
function budgetAllowsAnotherProvider(context: GatewayCallContext): boolean {
  const left = remaining(context);
  if (left === null) return true;
  // Deliberately a much lower bar than the FIRST attempt requires. The old
  // gate demanded a full minViableCallMs (10s) before failing over, which —
  // combined with the primary being handed the whole budget — is exactly why
  // the chain kept stopping at "insufficient budget remaining to fail over"
  // and never reached the last provider. Once the primary has already failed,
  // a short shot at a healthy fallback strictly beats returning nothing.
  return left >= TIMEOUT_CONFIG.minFallbackCallMs + TIMEOUT_CONFIG.responseMarginMs;
}

/**
 * The timeout for one provider attempt.
 *
 * THE fix for the reported failure mode. Previously each provider was handed
 * `min(requestTimeout, wholeRemainingBudget)`, so a single slow backend
 * (OpenRouter at 20-50s) consumed the entire request deadline and the chain
 * never reached the providers behind it. Now every provider gets a short,
 * individually-tunable leash; the request deadline still applies as a hard
 * ceiling on top.
 */
function attemptTimeoutFor(providerId: ProviderId, request: ProviderRequest, context: GatewayCallContext): number {
  const perProvider = PROVIDERS[providerId].attemptTimeoutMs ?? TIMEOUT_CONFIG.providerAttemptMs;
  const left = remaining(context);
  const ceiling =
    left === null ? request.timeoutMs : Math.min(request.timeoutMs, Math.max(0, left - TIMEOUT_CONFIG.responseMarginMs));
  return Math.min(perProvider, ceiling);
}

function logAttempt(params: {
  requestId: string;
  provider: AiProvider;
  attempt: number;
  fallbackCount: number;
  latencyMs: number;
  estimatedTokens: number;
  task: TaskType;
  result: ProviderResult;
}): void {
  const { requestId, provider, attempt, fallbackCount, latencyMs, estimatedTokens, task, result } =
    params;

  // Prompts are never logged — only a token estimate. Provider messages pass
  // through sanitizeMessage, which redacts anything key-shaped.
  const base =
    `[LabDraft AI] req=${requestId} task=${task} provider=${provider.id} model=${provider.model} ` +
    `latency=${latencyMs}ms attempt=${attempt} fallback=${fallbackCount} est_tokens=${estimatedTokens}`;

  if (result.ok) {
    const usage = result.usage;
    const tokens =
      usage &&
      (usage.promptTokens !== undefined ||
        usage.completionTokens !== undefined ||
        usage.totalTokens !== undefined)
        ? ` tokens_prompt=${usage.promptTokens ?? "n/a"} tokens_completion=${usage.completionTokens ?? "n/a"} tokens_total=${usage.totalTokens ?? "n/a"}`
        : "";
    console.log(`${base} status=ok${tokens}`);
    return;
  }

  const { kind, status, message } = result.failure;
  console.error(
    `${base} status=error kind=${kind} http=${status ?? "n/a"} message="${sanitizeMessage(message)}"`
  );
}

/**
 * Routes one logical model call through the failover chain.
 *
 * Tries each eligible provider at most once, in priority order, stopping at
 * the first success. Falls through on anything that is a property of the
 * provider (rate limit, auth, timeout, unavailable, transient) and stops
 * immediately on a malformed request (`permanent`), which every provider
 * would reject identically.
 */
export async function generate(
  request: ProviderRequest,
  context: GatewayCallContext
): Promise<GatewayResult> {
  validateAiEnvironment();

  const task = context.task ?? "default";
  const requestId = context.requestId ?? newRequestId();
  const estimatedTokens = estimateTokens(request.prompt);
  let chain = resolveChain(task).filter((provider) => !context.excludeProviders?.includes(provider.id));

  // Move a pinned provider to the front, keeping the remainder as failover.
  // Silently ignored when that provider is unconfigured or cooling — a pin is
  // a preference, never an override of health.
  if (context.preferProvider) {
    const pinned = chain.find((p) => p.id === context.preferProvider);
    if (pinned) chain = [pinned, ...chain.filter((p) => p.id !== pinned.id)];
  }

  if (chain.length === 0) {
    const cooling = getConfiguredProviders().length > 0 && soonestRecoveryMs() !== null;
    const message = cooling ? "all configured AI providers are cooling down" : "no AI provider is configured";
    const failure: ProviderFailure = {
      kind: "unavailable",
      message
    };
    console.error(
      `[LabDraft AI] req=${requestId} task=${task} status=error kind=unavailable ` +
        `message="${message}"`
    );
    return { ok: false, failure, providerId: "none", model: "none", fallbackCount: 0, requestId };
  }

  let lastFailure: ProviderFailure = { kind: "unavailable", message: "no provider attempted" };
  let lastProvider = chain[0];
  /** Server-side only: which providers were tried and why each declined.
   *  Logged on the all-down path so an operator can see the whole picture in
   *  one line, and never returned to the client. */
  const attempted: string[] = [];

  for (let index = 0; index < chain.length; index++) {
    const provider = chain[index];
    lastProvider = provider;

    const timeoutMs = attemptTimeoutFor(provider.id, request, context);
    const startedAt = Date.now();
    const result = await provider.generate({ ...request, timeoutMs });
    const latencyMs = Date.now() - startedAt;

    logAttempt({
      requestId,
      provider,
      attempt: context.attempt,
      fallbackCount: index,
      latencyMs,
      estimatedTokens,
      task,
      result
    });

    // Pure observer — see lib/ai/metrics.ts. Records what just happened for
    // the developer dashboard and influences nothing: routing, failover,
    // health and retries all behave identically with it removed.
    recordAttempt({
      requestId,
      task,
      providerId: provider.id,
      model: provider.model,
      latencyMs,
      status: result.ok ? "ok" : "error",
      fallbackCount: index,
      attempt: context.attempt,
      tokens: result.ok ? result.usage?.totalTokens ?? estimatedTokens : estimatedTokens,
      failureKind: result.ok ? undefined : result.failure.kind,
      message: result.ok ? undefined : result.failure.message
    });

    if (result.ok) {
      recordSuccess(provider.id, latencyMs);
      return {
        ...result,
        providerId: provider.id,
        model: provider.model,
        fallbackCount: index,
        requestId
      };
    }

    recordFailure(provider.id, result.failure.kind, latencyMs, {
      retryAfterMs: result.failure.retryAfterMs,
      message: result.failure.message
    });
    attempted.push(`${provider.id}:${result.failure.kind}`);
    lastFailure = result.failure;

    if (!shouldFailover(result.failure.kind)) break;
    if (index === chain.length - 1) break;
    if (!budgetAllowsAnotherProvider(context)) {
      console.error(
        `[LabDraft AI] req=${requestId} task=${task} status=error kind=timeout ` +
          `message="insufficient budget remaining to fail over"`
      );
      break;
    }
  }

  // Every eligible provider declined. Log the full picture server-side —
  // which providers were tried and why each one refused — so an operator can
  // diagnose from one line. None of this reaches the user: routes map this
  // onto a friendly "temporarily unavailable" message.
  console.error(
    `[LabDraft AI] req=${requestId} task=${task} status=exhausted ` +
      `tried=${attempted.join(",") || "none"} recovery_ms=${soonestRecoveryMs() ?? "unknown"}`
  );

  return {
    ok: false,
    failure: lastFailure,
    providerId: lastProvider.id,
    model: lastProvider.model,
    fallbackCount: Math.max(0, chain.length - 1),
    requestId
  };
}

/**
 * Lightweight snapshot of the whole pool: which providers exist, whether they
 * are configured, healthy, cooling and until when, plus rolling counters.
 * Safe to serialize (no secrets) and cheap enough to expose on an
 * admin/debug route later.
 */
export function getPoolStatus() {
  const health = new Map(getAllHealth().map((h) => [h.id, h]));
  return {
    order: describeChain(),
    soonestRecoveryMs: soonestRecoveryMs(),
    providers: getProviderMetadata().map((meta) => {
      const h = health.get(meta.id);
      return {
        ...meta,
        status: h?.healthy === false ? ("cooling" as const) : ("healthy" as const),
        cooldownUntil: h?.cooldownUntil ?? null,
        successCount: h?.successCount ?? 0,
        failureCount: h?.failureCount ?? 0,
        consecutiveFailures: h?.consecutiveFailures ?? 0,
        lastFailureKind: h?.lastFailureKind ?? null,
        lastLatencyMs: h?.lastLatencyMs ?? null
      };
    })
  };
}

/** Diagnostics: the resolved chain for a task, by id. */
export function describeChain(task: TaskType = "default"): string[] {
  return resolveChain(task).map((p) => p.id);
}

export { getProviderMetadata, registeredProviderIds };
