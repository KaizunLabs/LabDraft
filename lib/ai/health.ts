import { HEALTH_CONFIG, PROVIDER_IDS, type ProviderId } from "@/lib/ai/config";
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
    lastFailureKind: null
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
}

export function recordFailure(id: ProviderId, kind: ProviderFailureKind, latencyMs: number): void {
  const health = entry(id);
  const now = Date.now();
  health.failureCount += 1;
  health.consecutiveFailures += 1;
  health.lastFailureAt = now;
  health.lastLatencyMs = latencyMs;
  health.lastFailureKind = kind;

  // A rate limit is parked immediately rather than after N failures: the
  // provider has explicitly told us to back off, and burning the remaining
  // attempts against it would just deepen the limit.
  if (kind === "rate_limit") {
    health.cooldownUntil = now + HEALTH_CONFIG.rateLimitCooldownMs;
    health.healthy = false;
    return;
  }

  // A malformed request says nothing about provider health — it would fail
  // identically everywhere — so it must never open the breaker.
  if (kind === "permanent") return;

  if (health.consecutiveFailures >= HEALTH_CONFIG.failureThreshold) {
    health.cooldownUntil = now + HEALTH_CONFIG.cooldownMs;
    health.healthy = false;
  }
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
