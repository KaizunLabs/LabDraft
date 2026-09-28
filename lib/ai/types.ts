import type { ProviderId, TaskType } from "@/lib/ai/config";
import type { BulkJobContext } from "@/lib/bulk-limits";

/**
 * The provider contract every AI backend implements (lib/ai/providers/*).
 *
 * A provider performs exactly ONE model call and translates its transport's
 * failure modes into the normalized `ProviderFailure` below. Everything above
 * it — failover, retry policy, deadline budgeting, health tracking — is
 * provider-agnostic, so adding a backend means writing one adapter and
 * registering it, never touching the gateway or the retry loop.
 *
 * No transport types leak across this boundary: no vendor SDK classes, no
 * `Headers`, no raw responses. A caller reasons about a failure entirely from
 * `kind` + `status` + `retryAfterMs`.
 */

/** Tuning knobs a caller may set per request. Both optional; the provider
 *  applies the same defaults the app has always used. */
export type AiCallOptions = {
  temperature?: number;
  maxTokens?: number;
  /** Position of this call within a bulk job, when it belongs to one, plus
   *  the job's Accurate/Fast intent and which reassignment round this is.
   *  Lets the gateway spread a large job across providers' separate quotas
   *  (see lib/ai/distribution.ts). Absent for single generation, which keeps
   *  the plain priority-order chain. */
  bulk?: BulkJobContext;
};

/** Token accounting, when the provider reports it. Every field is optional —
 *  providers differ in what they return and some return nothing — so this is
 *  strictly observability and never drives control flow. */
export type TokenUsage = {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
};

/**
 * Normalized failure classes. These are exactly the distinctions the failover
 * and retry policies need — no more, no less:
 *
 * - `timeout`     — ran out of time. Not retried on the same provider (a retry
 *                   races the same deadline), but another provider may be fast
 *                   enough, so it does trigger failover.
 * - `rate_limit`  — HTTP 429. Retryable after a real pause, and failover-worthy
 *                   since a different provider has a separate quota.
 * - `auth`        — 401/403. This provider is misconfigured or its key is
 *                   rejected. Hopeless to retry, but a *different* provider
 *                   will very likely work — the single strongest failover case.
 * - `unavailable` — 404/503 or a network-level failure. The provider (or the
 *                   requested model) isn't reachable; try the next one.
 * - `transient`   — any other 5xx or unclassified error. Retry, then failover.
 * - `permanent`   — 400/422: the request itself is malformed. The ONLY class
 *                   that must NOT fail over — an identical request would be
 *                   rejected by every provider, so trying more just multiplies
 *                   cost and latency for a guaranteed failure.
 * - `policy`      — this provider declined the content. Do not retry it or
 *                   affect its health for unrelated prompts; another approved
 *                   provider may make a different decision.
 */
export type ProviderFailureKind =
  | "timeout"
  | "rate_limit"
  | "auth"
  | "unavailable"
  | "transient"
  | "policy"
  | "permanent";

export type ProviderFailure = {
  kind: ProviderFailureKind;
  /** Upstream HTTP status when the failure came from a response. Absent for
   *  transport-level failures (timeouts, socket errors). */
  status?: number;
  /** Provider-suggested wait before retrying, normalized to ms from whatever
   *  header format the provider used. Null when it made no suggestion. */
  retryAfterMs?: number | null;
  /** Human-readable detail for logs only. Never surfaced to end users: routes
   *  map failures onto their own generic messages. */
  message: string;
};

/** True when trying a DIFFERENT provider could plausibly succeed. Only a
 *  malformed request (`permanent`) is excluded — everything else is a
 *  property of this provider, not of the request. */
export function shouldFailover(kind: ProviderFailureKind): boolean {
  return kind !== "permanent";
}

/** True when retrying the SAME provider could plausibly succeed inside the
 * current request. Rate limits are deliberately excluded: the health tracker
 * parks them immediately, so waiting only to re-enter an empty chain wastes
 * latency and risks hammering an exhausted free tier. */
export function isRetryableSameProvider(kind: ProviderFailureKind): boolean {
  return kind === "transient";
}

export type ProviderResult =
  | { ok: true; content: string; usage?: TokenUsage }
  | { ok: false; failure: ProviderFailure };

/** One model call's fully-resolved parameters. The gateway resolves caller
 *  options and the deadline-derived timeout into this, so providers never
 *  read config or compute budgets themselves. */
export type ProviderRequest = {
  prompt: string;
  temperature: number;
  maxTokens: number;
  /** Hard per-call timeout in ms, already derived from the route's remaining
   *  execution budget by the caller. */
  timeoutMs: number;
};

/** What `getModelInfo()` reports. Non-secret and safe to log. */
export type ModelInfo = {
  provider: ProviderId;
  displayName: string;
  model: string;
  maxTokens: number;
  supportsJSON: boolean;
  supportsStreaming: boolean;
  supportsImages: boolean;
  recommendedTasks: TaskType[];
};

/** Outcome of an out-of-band liveness probe. */
export type HealthCheckResult = {
  healthy: boolean;
  latencyMs: number;
  /** Present only when unhealthy; already sanitized for logging. */
  error?: string;
};

export interface AiProvider {
  /** Stable short id, used in logs and as the registry key. */
  readonly id: ProviderId;
  readonly displayName: string;
  /** Lower is tried first. Mirrors config, surfaced for the registry. */
  readonly priority: number;

  /** The model this provider will call, resolved from config at access time
   *  so an env change is reflected without a rebuild. */
  readonly model: string;

  /** True when the provider's API key is present. A provider that is not
   *  configured is skipped entirely — never called, never failed over to —
   *  which is what lets the app boot and run with any subset of keys. */
  isConfigured(): boolean;

  supportsJSON(): boolean;
  supportsStreaming(): boolean;
  supportsImages(): boolean;
  getModelInfo(): ModelInfo;

  /** Out-of-band liveness probe. Never called on the request path — it is for
   *  diagnostics and future scheduled monitoring, and uses its own short
   *  budget so it cannot compete with real traffic. */
  healthCheck(): Promise<HealthCheckResult>;

  /**
   * Performs exactly one model call. Implementations MUST NOT retry
   * internally — retry and failover belong to the layers above, and a
   * provider retrying on its own would silently stack attempts past the
   * route's execution budget. Implementations MUST NOT throw for provider
   * errors; every failure returns `{ ok: false, failure }`.
   */
  generate(request: ProviderRequest): Promise<ProviderResult>;
}

/** Registry-facing snapshot of a provider, combining static config with live
 *  health. Safe to serialize: contains no secrets. */
export type ProviderMetadata = {
  id: ProviderId;
  displayName: string;
  priority: number;
  /** Has an API key configured. */
  enabled: boolean;
  /** Eligible for normal product traffic, not merely registered. */
  productionEnabled: boolean;
  /** Effective model is on the free-production allowlist. */
  freeProductionApproved: boolean;
  /** Rejected override name only; environment values are never exposed. */
  rejectedModelOverrideEnvVar: string | null;
  /** Not currently in a failure cooldown. */
  healthy: boolean;
  supportsJSON: boolean;
  supportsStreaming: boolean;
  supportsImages: boolean;
  maxTokens: number;
  recommendedTasks: TaskType[];
  defaultModel: string;
};
