import { complete as gatewayComplete, route } from "@/lib/ai/gateway";
import type { AiCallOptions } from "@/lib/ai/types";
import { remainingMs, type Deadline } from "@/lib/deadline";

/**
 * The app's AI entry point. Every route calls generateCompletion or
 * generateParsed and nothing else; routes never construct a client, pick a
 * provider, or talk to a vendor SDK.
 *
 * Layering (Phase 0.1):
 *
 *   route.ts
 *     └─ client.ts   ← you are here: retry policy + deadline budgeting
 *          └─ gateway.ts   provider routing + structured logging
 *               └─ providers/*.ts   one vendor SDK call, errors normalized
 *
 * Retry policy lives here rather than in a provider on purpose: it is
 * provider-agnostic, and a provider that retried internally would silently
 * stack attempts past the route's execution budget. Providers report
 * normalized failures (see lib/ai/types.ts) and this loop decides what a
 * given failure class is worth.
 */

export type { AiCallOptions };

/** The model the active provider will use. Retained as a named export for
 *  backwards compatibility; the gateway is the source of truth. */
export const AI_MODEL = route().model;

/** Hard ceiling on any single completion call even if more of the route's
 *  budget remains — a call that hasn't returned by then won't. In practice
 *  the deadline below almost always binds first, since preflight has already
 *  spent part of the budget. */
const MAX_SINGLE_CALL_MS = 55_000;

/** Below this much remaining budget, a fresh (or retried) call has no
 *  realistic chance to finish — skip it instead of starting a doomed call. */
const MIN_VIABLE_CALL_MS = 10_000;

/** Reserved out of the remaining budget for parsing the response and
 *  serializing/writing the route's own JSON reply after the call returns. */
const RESPONSE_MARGIN_MS = 1_500;

/** Pause before retrying a transient (non-timeout, non-rate-limit) provider
 *  error such as a 5xx or a network blip. */
const PRE_RETRY_SLEEP_MS = 400;

/** Fallback pause before retrying a 429 when the provider's response carried
 *  no `retry-after` — long enough to give a per-minute limit a real chance to
 *  clear, unlike the 400ms used for generic transient errors. */
const RATE_LIMIT_RETRY_MS = 3_000;
/** Upper bound on how long we'll honor a `retry-after` for — a
 *  provider-suggested wait longer than this has no realistic chance of
 *  finishing inside the route's own execution budget anyway. */
const MAX_RATE_LIMIT_RETRY_MS = 15_000;

/** Derives this attempt's per-call timeout from what's actually left on the
 *  clock, instead of a fixed constant. Returns null when there isn't enough
 *  budget left to bother — the caller should treat that as "out of time"
 *  rather than attempting (and inevitably losing) a race against the deadline. */
function callTimeoutFor(deadline: Deadline): number | null {
  const budget = remainingMs(deadline) - RESPONSE_MARGIN_MS;
  if (budget < MIN_VIABLE_CALL_MS) return null;
  return Math.min(budget, MAX_SINGLE_CALL_MS);
}

type AiResult = { ok: true; content: string } | { ok: false; timedOut: boolean };

/** Called at points where a stage boundary is worth recording; wired to
 *  lib/timing.ts's Timer.mark by callers, but kept as a plain callback type
 *  here so this module has no dependency on how (or whether) timing is logged. */
type TimingMark = (stage: string) => void;

export async function generateCompletion(
  prompt: string,
  opts: AiCallOptions | undefined,
  deadline: Deadline,
  onMark?: TimingMark
): Promise<AiResult> {
  // Providers intermittently shed load with instant 429/503 errors — retry
  // those once after a pause. Timeouts and permanent failures (bad request,
  // auth, ...) are never retried, and every attempt's timeout is derived from
  // whatever's actually left on the clock rather than a fixed value, so a
  // retry here can never push the total past the route's execution budget.
  for (let attempt = 0; attempt < 2; attempt++) {
    const callTimeout = callTimeoutFor(deadline);
    if (callTimeout === null) {
      return { ok: false, timedOut: true };
    }
    onMark?.("ai_request_start");

    const result = await gatewayComplete(
      {
        prompt,
        temperature: opts?.temperature ?? 0.2,
        maxTokens: opts?.maxTokens ?? 4096,
        timeoutMs: callTimeout
      },
      { attempt: attempt + 1 }
    );
    onMark?.("ai_response");

    if (result.ok) {
      return { ok: true, content: result.content };
    }

    const failure = result.failure;
    if (failure.kind === "timeout") return { ok: false, timedOut: true };
    // A permanent failure (bad request/auth/etc.) can't succeed on a second
    // try — failing fast here is what stops the app from silently doubling
    // its request count against the provider for an error retrying can't fix.
    if (failure.kind === "permanent") return { ok: false, timedOut: false };

    if (attempt === 0) {
      // Rate limits get their own, longer wait — 400ms is nowhere near
      // enough for a per-minute limit to clear — and honor the provider's
      // own `retry-after` when it sent one, capped so a suggested wait
      // can't eat the whole remaining budget by itself.
      const pause =
        failure.kind === "rate_limit"
          ? Math.min(failure.retryAfterMs ?? RATE_LIMIT_RETRY_MS, MAX_RATE_LIMIT_RETRY_MS)
          : PRE_RETRY_SLEEP_MS;
      // Only worth pausing-then-retrying if there's still enough budget
      // left afterward for another real attempt.
      if (remainingMs(deadline) - pause < MIN_VIABLE_CALL_MS) {
        return { ok: false, timedOut: true };
      }
      await new Promise((r) => setTimeout(r, pause));
    }
  }
  return { ok: false, timedOut: false };
}

/**
 * Calls the model and parses/validates the response with `parse`. If the
 * model returns malformed output (parse returns null or throws), retries
 * once — a single retry materially improves success rates for JSON-mode
 * prompts. Every attempt (including this retry) is skipped once the shared
 * `deadline` no longer leaves enough budget for one to realistically finish,
 * so a malformed-output retry can never push the request past its execution
 * budget the way a fixed-attempt-count retry could.
 */
export async function generateParsed<T>(
  prompt: string,
  opts: AiCallOptions,
  parse: (content: string) => T | null,
  deadline: Deadline,
  onMark?: TimingMark
): Promise<{ ok: true; data: T } | { ok: false; timedOut: boolean }> {
  let timedOut = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (remainingMs(deadline) < MIN_VIABLE_CALL_MS + RESPONSE_MARGIN_MS) {
      // Not enough time left for another attempt to have a real chance —
      // stop here instead of racing (and losing to) the deadline.
      timedOut = true;
      break;
    }
    const result = await generateCompletion(prompt, opts, deadline, onMark);
    if (!result.ok) {
      timedOut = result.timedOut;
      if (timedOut) break;
      continue;
    }
    try {
      const parsed = parse(result.content);
      onMark?.("parsing");
      if (parsed !== null) return { ok: true, data: parsed };
    } catch {
      // Malformed model output — fall through to retry.
      onMark?.("parsing");
    }
    console.error("[LabDraft API] Malformed model output (attempt", attempt + 1, ")");
  }
  return { ok: false, timedOut };
}
