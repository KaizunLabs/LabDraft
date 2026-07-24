import { PROVIDER_IDS, type ProviderId, type TaskType } from "@/lib/ai/config";
import { sanitizeMessage } from "@/lib/ai/providers/base";

/**
 * Request/provider metrics for the developer dashboard.
 *
 * Strictly an observer: nothing here influences routing, retries, health or
 * failover — the gateway records into it and never reads back. Removing this
 * module would change no user-visible behaviour, which is the property that
 * lets it sit inside the AI Gateway without being part of its architecture.
 *
 * Scope and honesty:
 *   • State is in-memory and per-serverless-instance, exactly like
 *     lib/ai/health.ts. On a multi-instance deployment the dashboard shows
 *     the instance that served the dashboard request, not a global total.
 *     The dashboard says so rather than implying a fleet-wide view.
 *   • Counters roll over on a UTC day change so "today" means today.
 *
 * Privacy: prompts are never passed in and never stored. The only free text
 * retained is a provider's own error message, run through the same
 * `sanitizeMessage` redaction the logs use, so nothing key-shaped survives.
 */

export type AttemptStatus = "ok" | "error";

/** One provider attempt, as observed by the gateway. */
export type AttemptRecord = {
  requestId: string;
  task: TaskType;
  providerId: ProviderId | "none";
  model: string;
  latencyMs: number;
  status: AttemptStatus;
  /** How many providers were tried before this one (0 = first choice). */
  fallbackCount: number;
  /** 1-based attempt number within the caller's retry loop. */
  attempt: number;
  /** Estimated or reported tokens for this call. */
  tokens: number;
  failureKind?: string;
  message?: string;
};

/** Rolling window of recent attempts shown in the dashboard's live table. */
const RECENT_LIMIT = 40;

type ProviderStats = {
  requests: number;
  successes: number;
  failures: number;
  totalLatencyMs: number;
  lastRequestAt: number | null;
  lastError: { kind: string; message: string; at: number } | null;
};

type DayCounters = {
  /** UTC date key, e.g. "2026-07-24". */
  day: string;
  requests: number;
  tokens: number;
  fallbacks: number;
  retries: number;
  errors: number;
  successLatencyTotalMs: number;
  successCount: number;
};

function blankProvider(): ProviderStats {
  return {
    requests: 0,
    successes: 0,
    failures: 0,
    totalLatencyMs: 0,
    lastRequestAt: null,
    lastError: null
  };
}

function utcDay(at: number): string {
  return new Date(at).toISOString().slice(0, 10);
}

function blankDay(at: number): DayCounters {
  return {
    day: utcDay(at),
    requests: 0,
    tokens: 0,
    fallbacks: 0,
    retries: 0,
    errors: 0,
    successLatencyTotalMs: 0,
    successCount: 0
  };
}

const providerStats = new Map<ProviderId, ProviderStats>(PROVIDER_IDS.map((id) => [id, blankProvider()]));
let day = blankDay(Date.now());
let recent: (AttemptRecord & { at: number })[] = [];
const startedAt = Date.now();

function statsFor(id: ProviderId): ProviderStats {
  let found = providerStats.get(id);
  if (!found) {
    found = blankProvider();
    providerStats.set(id, found);
  }
  return found;
}

function rollDay(at: number): void {
  if (day.day !== utcDay(at)) day = blankDay(at);
}

export function recordAttempt(record: AttemptRecord): void {
  const at = Date.now();
  rollDay(at);

  day.requests += 1;
  day.tokens += Math.max(0, Math.round(record.tokens));
  if (record.attempt > 1) day.retries += 1;
  if (record.fallbackCount > 0) day.fallbacks += 1;

  if (record.status === "ok") {
    day.successCount += 1;
    day.successLatencyTotalMs += record.latencyMs;
  } else {
    day.errors += 1;
  }

  if (record.providerId !== "none") {
    const stats = statsFor(record.providerId);
    stats.requests += 1;
    stats.totalLatencyMs += record.latencyMs;
    stats.lastRequestAt = at;
    if (record.status === "ok") {
      stats.successes += 1;
    } else {
      stats.failures += 1;
      stats.lastError = {
        kind: record.failureKind ?? "unknown",
        message: sanitizeMessage(record.message ?? "").slice(0, 200),
        at
      };
    }
  }

  recent = [{ ...record, at }, ...recent].slice(0, RECENT_LIMIT);
}

export type ProviderMetrics = {
  id: ProviderId;
  requests: number;
  successes: number;
  failures: number;
  /** 0..1, or null when this provider has served nothing yet. */
  successRate: number | null;
  failureRate: number | null;
  averageLatencyMs: number | null;
  lastRequestAt: number | null;
  lastError: { kind: string; message: string; at: number } | null;
  /** Share of today's successful calls, 0..1. */
  usageShare: number;
};

export type MetricsSnapshot = {
  startedAt: number;
  today: {
    day: string;
    requests: number;
    tokens: number;
    fallbacks: number;
    retries: number;
    errors: number;
    averageGenerationMs: number | null;
  };
  providers: ProviderMetrics[];
  recent: (AttemptRecord & { at: number })[];
};

export function snapshotMetrics(): MetricsSnapshot {
  rollDay(Date.now());
  const totalSuccesses = PROVIDER_IDS.reduce((total, id) => total + statsFor(id).successes, 0);

  return {
    startedAt,
    today: {
      day: day.day,
      requests: day.requests,
      tokens: day.tokens,
      fallbacks: day.fallbacks,
      retries: day.retries,
      errors: day.errors,
      averageGenerationMs:
        day.successCount === 0 ? null : Math.round(day.successLatencyTotalMs / day.successCount)
    },
    providers: PROVIDER_IDS.map((id) => {
      const stats = statsFor(id);
      return {
        id,
        requests: stats.requests,
        successes: stats.successes,
        failures: stats.failures,
        successRate: stats.requests === 0 ? null : stats.successes / stats.requests,
        failureRate: stats.requests === 0 ? null : stats.failures / stats.requests,
        averageLatencyMs: stats.requests === 0 ? null : Math.round(stats.totalLatencyMs / stats.requests),
        lastRequestAt: stats.lastRequestAt,
        lastError: stats.lastError,
        usageShare: totalSuccesses === 0 ? 0 : stats.successes / totalSuccesses
      };
    }),
    recent
  };
}

/** Test seam — clears every counter. */
export function resetMetrics(): void {
  for (const id of PROVIDER_IDS) providerStats.set(id, blankProvider());
  day = blankDay(Date.now());
  recent = [];
}
