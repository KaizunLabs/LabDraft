import {
  PROVIDERS,
  PROVIDER_PRIORITY,
  RETRY_CONFIG,
  TIMEOUT_CONFIG,
  isProductionProvider,
  type ProviderId,
  type TaskType
} from "@/lib/ai/config";
import { generate as gatewayGenerate } from "@/lib/ai/gateway";
import { pickDistributedProvider, pickReassignedProvider } from "@/lib/ai/distribution";
import { getAllHealth, recordMalformedOutput, recordParsedSuccess, soonestRecoveryMs } from "@/lib/ai/health";
import { isRetryableSameProvider, type AiCallOptions } from "@/lib/ai/types";
import { remainingMs, type Deadline } from "@/lib/deadline";

/**
 * The app's AI entry point. Every route calls generateCompletion or
 * generateParsed and nothing else; no route constructs a client, picks a
 * provider, or touches a vendor SDK.
 *
 *   route.ts
 *     └─ client.ts    ← here: retry policy + deadline budgeting
 *          └─ gateway.ts     routing, failover, health, structured logging
 *               └─ registry.ts    provider lookup
 *                    └─ providers/*.ts   one call each, errors normalized
 *
 * Retry lives here rather than in a provider or the gateway because it is a
 * property of the logical request, not of any backend. The split is
 * deliberate: the gateway decides WHICH provider, this file decides HOW MANY
 * TIMES. Between them, a provider is never called twice for the same attempt,
 * and a rate-limited provider is parked by the health tracker so the second
 * attempt skips it rather than hammering the same limit.
 */

export type { AiCallOptions };

/** The default provider's model. Retained as a named export for backwards
 *  compatibility with pre-gateway callers; with failover in play the model
 *  that actually served a request is reported per-call in the gateway logs. */
export const AI_MODEL = PROVIDERS[PROVIDER_PRIORITY[0]].model();

/** Derives this attempt's per-call timeout from what is actually left on the
 *  clock. Returns null when too little remains for a call to have a real
 *  chance — the caller treats that as "out of time" rather than starting a
 *  request it will certainly lose to the deadline. */
function callTimeoutFor(deadline: Deadline): number | null {
  const budget = remainingMs(deadline) - TIMEOUT_CONFIG.responseMarginMs;
  if (budget < TIMEOUT_CONFIG.minViableCallMs) return null;
  return Math.min(budget, TIMEOUT_CONFIG.maxSingleCallMs);
}

type AiResult =
  | { ok: true; content: string; providerId: ProviderId }
  | { ok: false; timedOut: boolean; exhausted?: boolean; rejected?: boolean; permanent?: boolean };

/** Stage-boundary callback, wired to lib/timing.ts's Timer.mark by callers.
 *  Kept as a plain function type so this module has no dependency on how (or
 *  whether) timing is recorded. */
type TimingMark = (stage: string) => void;

/** Correlates every gateway log line belonging to one logical request,
 *  across retries and across providers. */
function newRequestId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export async function generateCompletion(
  prompt: string,
  opts: AiCallOptions | undefined,
  deadline: Deadline,
  onMark?: TimingMark,
  task: TaskType = "default",
  /** Supplied by generateParsed so its parse-retries share one id. Generated
   *  here when this function is the top-level entry point. */
  requestId: string = newRequestId(),
  excludeProviders: readonly ProviderId[] = []
): Promise<AiResult> {

  // Each iteration is one full pass over the failover chain. Only failures
  // that a repeat could plausibly fix (transient) are retried;
  // timeouts, auth problems and malformed requests return immediately, so a
  // retry can never push the total past the route's execution budget.
  for (let attempt = 0; attempt < RETRY_CONFIG.maxAttempts; attempt++) {
    const callTimeout = callTimeoutFor(deadline);
    if (callTimeout === null) {
      return { ok: false, timedOut: true };
    }
    onMark?.("ai_request_start");

    const result = await gatewayGenerate(
      {
        prompt,
        temperature: opts?.temperature ?? 0.2,
        maxTokens: opts?.maxTokens ?? 4096,
        timeoutMs: callTimeout
      },
      {
        attempt: attempt + 1,
        task,
        requestId,
        deadline,
        excludeProviders,
        // Undefined for single generation and for small jobs — those keep
        // the plain priority-order chain untouched.
        //
        // The fallback covers Accurate mode, which deliberately declines to
        // distribute while the primary is healthy: a practical being RE-sent
        // after a failure must still start somewhere other than the provider
        // that just refused it, even though the job as a whole is staying
        // single-voice. First attempts are unaffected (both return undefined).
        preferProvider:
          pickDistributedProvider(opts?.bulk, task) ?? pickReassignedProvider(opts?.bulk, task)
      }
    );
    onMark?.("ai_response");

    if (result.ok) {
      return { ok: true, content: result.content, providerId: result.providerId as ProviderId };
    }

    const failure = result.failure;
    // `exhausted` means every configured, healthy provider declined — the
    // signal routes use to show a friendly "all models at capacity" state
    // rather than a raw 502/504. A malformed REQUEST (permanent) is excluded:
    // that is our bug, not a capacity problem.
    const rejected = failure.kind === "policy";
    const exhausted = failure.kind !== "permanent" && !rejected;
    if (failure.kind === "timeout") return { ok: false, timedOut: true, exhausted };
    if (rejected) return { ok: false, timedOut: false, rejected: true };
    if (!isRetryableSameProvider(failure.kind)) {
      // Auth / unavailable / permanent: every eligible provider has already
      // been tried by the gateway, and none of these improve on repetition.
      return { ok: false, timedOut: false, exhausted, permanent: failure.kind === "permanent" };
    }

    if (attempt < RETRY_CONFIG.maxAttempts - 1) {
      // Kept generic for future retryable classes; rate limits are parked by
      // health.ts and therefore fail over rather than retrying the same tier.
      const pause =
        failure.kind === "rate_limit"
          ? Math.min(
              failure.retryAfterMs ?? RETRY_CONFIG.rateLimitPauseMs,
              RETRY_CONFIG.maxRateLimitPauseMs
            )
          : RETRY_CONFIG.transientPauseMs;
      // Only worth pausing then retrying if enough budget survives the pause.
      if (remainingMs(deadline) - pause < TIMEOUT_CONFIG.minViableCallMs) {
        return { ok: false, timedOut: true, exhausted: true };
      }
      await new Promise((r) => setTimeout(r, pause));
    }
  }
  return { ok: false, timedOut: false, exhausted: true };
}

/**
 * Calls the model and parses/validates the response with `parse`. If the
 * model returns malformed output (parse returns null or throws), retries
 * once — a single retry materially improves success rates for JSON-mode
 * prompts. Every attempt is skipped once the shared `deadline` no longer
 * leaves enough budget for one to realistically finish, so a
 * malformed-output retry can never push the request past its execution
 * budget the way a fixed-attempt-count retry could.
 */
export async function generateParsed<T>(
  prompt: string,
  opts: AiCallOptions,
  parse: (content: string) => T | null,
  deadline: Deadline,
  onMark?: TimingMark,
  task: TaskType = "default"
): Promise<{ ok: true; data: T } | { ok: false; timedOut: boolean; exhausted?: boolean; rejected?: boolean; invalidOutput?: boolean }> {
  // One id for the whole logical request. Generated here rather than per
  // model call so that every line in the log — across parse-retries AND
  // across failover hops — correlates back to the single user action that
  // caused them. Previously one request produced several unrelated ids,
  // which made a multi-provider failure impossible to reconstruct.
  const requestId = newRequestId();
  let timedOut = false;
  let exhausted = false;
  let rejected = false;
  const excluded: ProviderId[] = [];
  let invalidOutput = false;
  for (let attempt = 0; attempt < RETRY_CONFIG.maxAttempts; attempt++) {
    if (remainingMs(deadline) < TIMEOUT_CONFIG.minViableCallMs + TIMEOUT_CONFIG.responseMarginMs) {
      // Not enough time left for another attempt to have a real chance —
      // stop here instead of racing (and losing to) the deadline.
      timedOut = true;
      break;
    }
    const result = await generateCompletion(prompt, opts, deadline, onMark, task, requestId, excluded);
    if (!result.ok) {
      timedOut = result.timedOut;
      exhausted = !invalidOutput && Boolean(result.exhausted);
      rejected = Boolean(result.rejected);
      // The gateway already walked every eligible provider. Repeating the
      // whole chain cannot add capacity and may re-hit auth/model failures.
      if (timedOut || exhausted || rejected || result.permanent) break;
      continue;
    }
    let malformedJson = false;
    try {
      const parsed = parse(result.content);
      onMark?.("parsing");
      if (parsed !== null) {
        // Only a parsed response proves the model is holding the JSON
        // contract, so this — not transport success — clears the streak.
        recordParsedSuccess(result.providerId);
        return { ok: true, data: parsed };
      }
    } catch (error) {
      malformedJson = error instanceof SyntaxError;
      onMark?.("parsing");
    }

    // JSON syntax failures indicate a broken transport contract. A valid JSON
    // response rejected by a route validator is only excluded for this request:
    // it must not park an otherwise healthy provider for unrelated practicals.
    excluded.push(result.providerId);
    invalidOutput = true;
    if (malformedJson) recordMalformedOutput(result.providerId);
    exhausted = false;
    console.error(
      `[LabDraft API] req=${requestId} invalid output from provider=${result.providerId} ` +
        `kind=${malformedJson ? "json" : "contract"} attempt=${attempt + 1} — failing over`
    );
  }
  return { ok: false, timedOut, exhausted, rejected, ...(invalidOutput ? { invalidOutput: true } : {}) };
}

/**
 * Whether every provider is currently unavailable, plus a rough estimate of
 * when the first one returns. Routes use this to render the friendly
 * "temporarily unavailable" state; it is never derived from a raw HTTP code.
 */
export function providerPoolExhausted(): { exhausted: boolean; retryAfterMs: number | null; rateLimitRetryAfterMs: number | null } {
  const retryAfterMs = soonestRecoveryMs();
  const now = Date.now();
  const rateLimitRecovery = getAllHealth()
    .filter((provider) => isProductionProvider(provider.id) && provider.lastFailureKind === "rate_limit" && provider.cooldownUntil !== null)
    .map((provider) => provider.cooldownUntil! - now)
    .filter((remaining) => remaining > 0);
  return {
    exhausted: retryAfterMs !== null,
    retryAfterMs,
    rateLimitRetryAfterMs: rateLimitRecovery.length > 0 ? Math.min(...rateLimitRecovery) : null
  };
}
