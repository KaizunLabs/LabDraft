/**
 * The provider contract every AI backend implements (lib/ai/providers/*).
 *
 * Phase 0.1 introduces this purely as an abstraction boundary — Groq remains
 * the only registered provider and behaviour is unchanged. The point of the
 * boundary is where it sits: a provider performs exactly ONE model call and
 * translates its SDK's failure modes into the normalized `ProviderFailure`
 * below. Everything above it (retry policy, deadline budgeting, parse
 * retries) is provider-agnostic and lives in lib/ai/client.ts, so adding a
 * future provider means writing one adapter, not touching the retry loop.
 *
 * No transport/runtime types leak across this boundary: no Groq classes, no
 * `Headers`, no SDK error instances. A caller can reason about a failure
 * entirely from `kind` + `status` + `retryAfterMs`.
 */

/** Tuning knobs a caller may set per request. Both are optional; the provider
 *  applies the same defaults the app has always used. */
export type AiCallOptions = { temperature?: number; maxTokens?: number };

/** Token accounting, when the provider reports it. Every field is optional —
 *  providers differ in what they return, and some return nothing at all, so
 *  this is strictly for logging/observability and never drives control flow. */
export type TokenUsage = {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
};

/**
 * Normalized failure classes, chosen to be exactly the distinctions the retry
 * policy actually needs:
 *
 * - `timeout`     — the call ran out of time. Never retried: a retry would be
 *                   racing the same deadline that just expired.
 * - `rate_limit`  — provider is shedding load (HTTP 429). Retryable, but only
 *                   after a real pause; `retryAfterMs` carries the provider's
 *                   own suggestion when it sent one.
 * - `permanent`   — the request itself is invalid (bad request, auth, not
 *                   found, unprocessable). Never retried: an identical second
 *                   call cannot produce a different outcome.
 * - `transient`   — anything else (5xx, connection blip). Retryable after a
 *                   short pause.
 */
export type ProviderFailureKind = "timeout" | "rate_limit" | "permanent" | "transient";

export type ProviderFailure = {
  kind: ProviderFailureKind;
  /** Upstream HTTP status when the failure came from an HTTP response.
   *  Absent for transport-level failures (timeouts, socket errors). */
  status?: number;
  /** Provider-suggested wait before retrying, already converted to ms from
   *  whatever header format the provider used. Null when it made no
   *  suggestion — the caller then applies its own default pause. */
  retryAfterMs?: number | null;
  /** Human-readable detail for logs. Never surfaced to end users: the API
   *  routes map failures onto their own generic messages. */
  message: string;
};

export type ProviderResult =
  | { ok: true; content: string; usage?: TokenUsage }
  | { ok: false; failure: ProviderFailure };

/** One model call's fully-resolved parameters. The gateway resolves caller
 *  options and the deadline-derived timeout into this before handing it to a
 *  provider, so providers never read config or compute budgets themselves. */
export type ProviderRequest = {
  prompt: string;
  temperature: number;
  maxTokens: number;
  /** Hard per-call timeout in ms, already derived from the route's remaining
   *  execution budget by the caller. */
  timeoutMs: number;
};

export interface AiProvider {
  /** Stable short id used in logs and in the gateway's registry (e.g. "groq"). */
  readonly id: string;
  /** The model this provider instance will call, after env resolution.
   *  Read at call time rather than construction so it always reflects what
   *  was actually used. */
  readonly model: string;
  /**
   * Performs exactly one model call. Implementations MUST NOT retry
   * internally — retry policy is the caller's concern (lib/ai/client.ts), and
   * a provider retrying on its own would silently stack attempts past the
   * route's execution budget. Implementations MUST NOT throw for provider
   * errors; every failure comes back as `{ ok: false, failure }`.
   */
  complete(request: ProviderRequest): Promise<ProviderResult>;
}
