import { HEALTH_CONFIG, PROVIDER_IDS, PRODUCTION_PROVIDER_IDS, type ProviderId } from "@/lib/ai/config";
import type { ProviderFailureKind } from "@/lib/ai/types";

/**
 * Per-provider health tracking and circuit breaking.
 *
 * Two jobs:
 *   1. Record outcomes so the gateway can report, and operators can inspect,
 *      how each provider is actually performing.
 *   2. Park a failing provider in a short cooldown so the failover chain
 *      stops paying its latency/quota cost on every subsequent request —
 *      this is what prevents a dead provider from turning into a retry storm.
 *
 * Recovery is automatic and requires no scheduler: cooldown is a timestamp,
 * and the first request after it passes probes the provider again. If that
 * probe succeeds the breaker closes; if it fails the provider is parked again.
 *
 * State is in-memory and therefore per-serverless-instance, matching the
 * existing rate-limit fallback (lib/rate-limit-store.ts). That is the right
 * trade here: health is a fast-changing, low-value-to-persist signal, and a
 * cold instance simply re-learns it on its first request.
 */

export type ProviderHealth = {
  id: ProviderId;
  /** False only while a cooldown is active. */
  healthy: boolean;
  lastSuccessAt: number | null;
  lastFailureAt: number | null;
  /** Latency of the most recent completed call, success or failure. */
  lastLatencyMs: number | null;
  successCount: number;
  failureCount: number;
  consecutiveFailures: number;
  /** Epoch ms until which this provider is skipped; null when closed. */
  cooldownUntil: number | null;
  /** Why the breaker opened, for diagnostics. */
  lastFailureKind: ProviderFailureKind | null;
  /** Consecutive unparseable responses. Tracked separately from transport
   *  failures: a provider whose HTTP layer is perfectly healthy but whose
   *  model cannot hold the JSON contract is still useless to this app. */
  consecutiveMalformed: number;
};

function blank(id: ProviderId): ProviderHealth {
  return {
    id,
    healthy: true,
    lastSuccessAt: null,
    lastFailureAt: null,
    lastLatencyMs: null,
    successCount: 0,
    failureCount: 0,
    consecutiveFailures: 0,
    cooldownUntil: null,
    lastFailureKind: null,
    consecutiveMalformed: 0
  };
}

const STATE = new Map<ProviderId, ProviderHealth>(PROVIDER_IDS.map((id) => [id, blank(id)]));

function entry(id: ProviderId): ProviderHealth {
  let found = STATE.get(id);
  if (!found) {
    found = blank(id);
    STATE.set(id, found);
  }
  return found;
}

/** Clears an expired cooldown so `healthy` reflects the current moment rather
 *  than the moment the breaker opened. Called by every read path. */
function refresh(health: ProviderHealth, now: number): ProviderHealth {
  if (health.cooldownUntil !== null && now >= health.cooldownUntil) {
    health.cooldownUntil = null;
    health.healthy = true;
    // Consecutive failures reset too: the provider gets a clean chance rather
    // than tripping the breaker again on its very next failure.
    health.consecutiveFailures = 0;
  }
  return health;
}

export function recordSuccess(id: ProviderId, latencyMs: number): void {
  const health = entry(id);
  const now = Date.now();
  health.successCount += 1;
  health.consecutiveFailures = 0;
  health.lastSuccessAt = now;
  health.lastLatencyMs = latencyMs;
  health.cooldownUntil = null;
  health.healthy = true;
  // NOT reset here. This records TRANSPORT success, and a provider returning
  // HTTP 200 with unparseable JSON succeeds at the transport layer every
  // time — clearing the counter here meant such a provider could never be
  // cooled, which is precisely the OpenRouter failure mode. Only a
  // successfully PARSED response clears it (recordParsedSuccess).
}

/** Clears the malformed-output streak. Called only when a response actually
 *  parsed, which is the sole evidence that the model is holding the contract. */
export function recordParsedSuccess(id: ProviderId): void {
  entry(id).consecutiveMalformed = 0;
}

/** Opens the breaker for `ms`, unless a longer cooldown is already running —
 *  a burst limit arriving after a quota exhaustion must not shorten it. */
function park(health: ProviderHealth, ms: number): void {
  const until = Date.now() + ms;
  health.cooldownUntil = Math.max(health.cooldownUntil ?? 0, until);
  health.healthy = false;
}

/**
 * Distinguishes a DAILY quota exhaustion from a burst rate limit.
 *
 * They arrive as the same HTTP 429 but need opposite handling: a burst limit
 * clears in seconds, while an exhausted free tier is gone for hours. Parking
 * the latter for only 30s meant every following request paid that provider's
 * latency again just to be told "no" — which is precisely how the request
 * budget got eaten before the chain could reach a provider that would work.
 *
 * Detection is deliberately heuristic (providers do not expose a machine
 * -readable distinction) and errs toward the SHORT cooldown: mis-parking a
 * healthy provider for 20 minutes is worse than re-probing a dead one.
 */
function looksLikeQuotaExhaustion(failure: { retryAfterMs?: number | null; message: string }): boolean {
  // An explicit Retry-After beyond a few minutes is unambiguous.
  if ((failure.retryAfterMs ?? 0) > 5 * 60_000) return true;
  const text = failure.message.toLowerCase();
  return (
    /per\s*day|\bTPD\b|\bRPD\b|daily|free[- ]tier quota|quota exceeded|exceeded your current quota|resource_exhausted/i.test(
      failure.message
    ) || text.includes("tokens per day")
  );
}

export function recordFailure(
  id: ProviderId,
  kind: ProviderFailureKind,
  latencyMs: number,
  /** Optional failure detail, used to tell a daily quota exhaustion apart
   *  from a transient burst limit. */
  detail?: { retryAfterMs?: number | null; message: string }
): void {
  const health = entry(id);
  const now = Date.now();
  health.failureCount += 1;
  health.lastFailureAt = now;
  health.lastLatencyMs = latencyMs;
  health.lastFailureKind = kind;

  // A content decision says nothing about availability for another prompt.
  if (kind === "policy") return;
  health.consecutiveFailures += 1;

  // A rate limit is parked immediately rather than after N failures: the
  // provider has explicitly told us to back off, and burning the remaining
  // attempts against it would just deepen the limit.
  if (kind === "rate_limit") {
    const quota = detail !== undefined && looksLikeQuotaExhaustion(detail);
    // A provider-supplied Retry-After is authoritative when it is longer than
    // our own default; capped so one absurd suggestion cannot park a provider
    // for the rest of the process's life.
    const suggested = Math.min(detail?.retryAfterMs ?? 0, 60 * 60_000);
    const base = quota ? HEALTH_CONFIG.quotaCooldownMs : HEALTH_CONFIG.rateLimitCooldownMs;
    park(health, Math.max(base, suggested));
    return;
  }

  // A timeout is a strong signal on its own — the provider is hanging, not
  // merely slow — so it parks immediately instead of waiting for the
  // consecutive-failure threshold. This is what stops a hung backend from
  // being re-tried on the next practical of a bulk job.
  if (kind === "timeout") {
    park(health, HEALTH_CONFIG.cooldownMs);
    return;
  }

  // Bad credentials and unavailable/retired models will not recover within a
  // single request or bulk job. Park immediately so parse retries and sibling
  // chunks do not keep sending data to an endpoint already known to be unusable.
  if (kind === "auth" || kind === "unavailable") {
    park(health, HEALTH_CONFIG.cooldownMs);
    return;
  }

  // A malformed request says nothing about provider health — it would fail
  // identically everywhere — so it must never open the breaker.
  if (kind === "permanent") return;

  if (health.consecutiveFailures >= HEALTH_CONFIG.failureThreshold) {
    park(health, HEALTH_CONFIG.cooldownMs);
  }
}

/**
 * Records that a provider returned syntactically valid transport but output
 * this app could not parse.
 *
 * Handled separately from `recordFailure` because the failure is invisible at
 * the transport layer: OpenRouter's free model returns HTTP 200 with
 * unparseable JSON. Without this the caller would keep retrying its slowest
 * provider for output it can never use.
 */
export function recordMalformedOutput(id: ProviderId): void {
  const health = entry(id);
  health.consecutiveMalformed += 1;
  health.failureCount += 1;
  health.lastFailureAt = Date.now();
  health.lastFailureKind = "transient";
  if (health.consecutiveMalformed >= HEALTH_CONFIG.malformedThreshold) {
    park(health, HEALTH_CONFIG.malformedCooldownMs);
  }
}

/**
 * Milliseconds until the first provider comes back, or null when none are
 * cooling. Powers the user-facing "try again in ~N minutes" hint on the
 * all-providers-down state.
 */
export function soonestRecoveryMs(): number | null {
  const now = Date.now();
  let soonest: number | null = null;
  for (const id of PRODUCTION_PROVIDER_IDS) {
    const health = refresh(entry(id), now);
    if (health.cooldownUntil === null) continue;
    const remaining = health.cooldownUntil - now;
    if (remaining > 0 && (soonest === null || remaining < soonest)) soonest = remaining;
  }
  return soonest;
}

/** True when the provider is not currently in cooldown. Does not consider
 *  whether an API key exists — that is `isConfigured()` on the provider. */
export function isHealthy(id: ProviderId): boolean {
  return refresh(entry(id), Date.now()).healthy;
}

/** Snapshot for diagnostics/logging. Returns a copy so callers cannot mutate
 *  tracker state. */
export function getHealth(id: ProviderId): ProviderHealth {
  return { ...refresh(entry(id), Date.now()) };
}

export function getAllHealth(): ProviderHealth[] {
  const now = Date.now();
  return PROVIDER_IDS.map((id) => ({ ...refresh(entry(id), now) }));
}

/** Test seam and operational escape hatch — clears all tracked state. */
export function resetHealth(): void {
  for (const id of PROVIDER_IDS) STATE.set(id, blank(id));
}
