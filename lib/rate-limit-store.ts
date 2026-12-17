import { createHash, randomUUID } from "crypto";
import { nativeRedisUrl, redisRestCredentials } from "./launch-readiness";
import { createNativeRedis } from "./native-redis";

/**
 * Redis-backed counters for rate limiting, duplicate suppression, concurrency
 * caps, and the daily AI spend guard — so limits hold across serverless
 * instances instead of resetting per warm lambda.
 *
 * Supports the Upstash REST protocol and private Redis connections. When no
 * store is configured, callers fall
 * back to the in-memory implementation in api-security.ts — per-instance
 * protection only, fine for dev/single-instance self-hosting.
 */

const redis = redisRestCredentials(process.env);
const redisUrl = redis ? null : nativeRedisUrl(process.env);
let native: ReturnType<typeof createNativeRedis> | undefined;
let connecting: Promise<void> | undefined;

export const kvConfigured = Boolean(redis || redisUrl);
/** Opt in after linking Redis for a high-traffic launch. A store outage then
 * rejects AI work instead of silently giving every instance its own quota. */
export const distributedLimitsRequired = process.env.AI_REQUIRE_DISTRIBUTED_LIMITS === "true";

declare global {
  // eslint-disable-next-line no-var
  var __labdraftKvWarned: boolean | undefined;
}

if (!kvConfigured && process.env.NODE_ENV === "production" && !globalThis.__labdraftKvWarned) {
  globalThis.__labdraftKvWarned = true;
  console.warn(
    "[LabDraft] No Redis/KV store configured (REST credentials or REDIS_URL). " +
      "Rate limits are per-instance only and will not hold across serverless instances."
  );
}

type PipelineResult = { result: unknown }[] | null;

/** Batches commands in one round trip. Returns null when the
 *  store is unconfigured or unreachable — callers treat that as "fall back". */
async function kvPipeline(commands: (string | number)[][]): Promise<PipelineResult> {
  if (redisUrl) {
    try {
      if (!native || native.status === "end") {
        native = createNativeRedis(redisUrl);
        connecting = native.connect();
      }
      const client = native;
      await connecting;
      // ioredis resolves batch commands to lowercase client method names.
      const batch = commands.map(([command, ...args]) => [String(command).toLowerCase(), ...args]);
      const results = await client.pipeline(batch).exec();
      if (results?.length === commands.length && results.every(([error]) => !error)) {
        return results.map(([, result]) => ({ result }));
      }
    } catch {
      // Connection details may include credentials.
    }
    console.error("[LabDraft] Native Redis pipeline failed");
    return null;
  }
  if (!redis) return null;
  try {
    const res = await fetch(`${redis.url}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${redis.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(commands),
      // A hung limiter must not stall generation longer than this.
      signal: AbortSignal.timeout(2000)
    });
    if (!res.ok) {
      console.error(`[LabDraft] KV pipeline HTTP ${res.status}`);
      return null;
    }
    const payload: unknown = await res.json();
    // Upstash can return HTTP 200 with per-command errors. Treat a partial
    // limiter update as an outage instead of interpreting missing counts as 0.
    if (!Array.isArray(payload) || payload.length !== commands.length ||
      payload.some((item) => !item || typeof item !== "object" ||
        "error" in item || !("result" in item))) {
      console.error("[LabDraft] KV pipeline returned an invalid command result");
      return null;
    }
    return payload as { result: unknown }[];
  } catch {
    // Network errors can include a credential-bearing URL; keep runtime logs generic.
    console.error("[LabDraft] KV pipeline request failed");
    return null;
  }
}

/** @deprecated Use sha256Hex instead. Alias kept for any transient callers. */
export function sha1Hex(input: string | Buffer): string {
  return sha256Hex(input);
}

export function sha256Hex(input: string | Buffer): string {
  return createHash("sha256").update(input).digest("hex");
}

function counterValue(raw: unknown): number | null {
  const count = typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : raw;
  return typeof count === "number" && Number.isSafeInteger(count) && count >= 0 ? count : null;
}

/** Fixed-window counters keyed by time bucket; INCR first so hammering while
 *  throttled never resets the window. Returns null on store failure. */
export async function kvCheckRateLimit(
  ip: string,
  minuteLimit: number,
  hourLimit: number
): Promise<{ limited: boolean } | null> {
  const now = Date.now();
  const mBucket = Math.floor(now / 60_000);
  const hBucket = Math.floor(now / 3_600_000);
  const mKey = `rl:m:${ip}:${mBucket}`;
  const hKey = `rl:h:${ip}:${hBucket}`;
  const results = await kvPipeline([
    ["INCR", mKey],
    ["PEXPIRE", mKey, 120_000],
    ["INCR", hKey],
    ["PEXPIRE", hKey, 7_200_000]
  ]);
  if (!results) return null;
  const minuteCount = counterValue(results[0].result);
  const hourCount = counterValue(results[2].result);
  if (!minuteCount || !hourCount) return null;
  return { limited: minuteCount > minuteLimit || hourCount > hourLimit };
}

/** SET NX so only the first sender of a payload within the window proceeds. */
export async function kvIsDuplicate(
  ip: string,
  payloadHash: string,
  windowMs: number
): Promise<boolean | null> {
  const results = await kvPipeline([["SET", `dup:${ip}:${payloadHash}`, "1", "PX", windowMs, "NX"]]);
  if (!results) return null;
  // SET ... NX returns OK when the key was fresh, null when it already existed.
  const result = results[0].result;
  return result === null ? true : result === "OK" ? false : null;
}

// Each request releases only its own lease, even after a timeout or expired lease.
const CONCURRENT_TTL_MS = 120_000;
const ACQUIRE_LEASE = `
local now = tonumber(ARGV[1])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now)
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[3]) then return 0 end
redis.call('ZADD', KEYS[1], now + tonumber(ARGV[2]), ARGV[4])
redis.call('PEXPIRE', KEYS[1], ARGV[2])
return 1
`;

export async function kvTryAcquireConcurrent(
  ip: string,
  max: number
): Promise<{ release: () => Promise<void> } | { denied: true } | null> {
  const key = "cc:leases:" + ip;
  const lease = randomUUID();
  const results = await kvPipeline([["EVAL", ACQUIRE_LEASE, 1, key, Date.now(), CONCURRENT_TTL_MS, max, lease]]);
  const result = results?.[0].result;
  if (result === 0) return { denied: true };
  if (result !== 1) return null;
  return {
    release: async () => { await kvPipeline([["ZREM", key, lease]]); }
  };
}

// This counts admitted requests. Provider retries count against provider quotas separately.
const configuredBudget = Number(process.env.AI_DAILY_REQUEST_BUDGET ?? 2000);
const DAILY_BUDGET = Number.isSafeInteger(configuredBudget) && configuredBudget > 0 ? configuredBudget : 0;

// In-memory fallback for development and single-instance self-hosting.
declare global {
  // eslint-disable-next-line no-var
  var __labdraftDailySpend: { day: string; count: number } | undefined;
}

function utcDay(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function checkDailyBudget(): Promise<{ ok: true } | { ok: false; reason: "exhausted" | "unavailable" }> {
  if (!DAILY_BUDGET) return { ok: false, reason: "unavailable" };
  const day = utcDay();
  const results = await kvPipeline([
    ["INCR", `spend:${day}`],
    ["PEXPIRE", `spend:${day}`, 172_800_000]
  ]);
  if (results) {
    const count = counterValue(results[0].result);
    if (count) {
      return count > DAILY_BUDGET
        ? { ok: false, reason: "exhausted" }
        : { ok: true };
    }
  }
  if (distributedLimitsRequired) return { ok: false, reason: "unavailable" };
  // Store unavailable — per-instance counter is better than nothing.
  const local = globalThis.__labdraftDailySpend;
  if (!local || local.day !== day) {
    globalThis.__labdraftDailySpend = { day, count: 1 };
    return { ok: true };
  }
  local.count += 1;
  return local.count > DAILY_BUDGET ? { ok: false, reason: "exhausted" } : { ok: true };
}

/**
 * Per-subject guest quota counters for daily runs and monthly practicals.
 *
 * Signed-in users are counted in Postgres (`usage_counters`, migration 004),
 * which is durable and readable by the user. Guests have no row there — they
 * have no account — so their daily allowance is counted here instead, keyed
 * by the rate-limit subject resolved in lib/auth/usage.ts (signed device
 * cookie, falling back to IP).
 *
 * Split into peek and increment rather than the INCR-first pattern used by
 * the sliding-window limiter above. That pattern is right for a burst limiter,
 * where hammering while throttled must not reset the window. It is wrong for a
 * daily allowance: a request that fails validation, or that the AI layer never
 * serves, would consume part of the user's quota for the day. Here the count
 * is read before the work and incremented only after it succeeds.
 */

declare global {
  // eslint-disable-next-line no-var
  var __labdraftDailyQuota: Map<string, { day: string; count: number }> | undefined;
}

function localQuotaStore(): Map<string, { day: string; count: number }> {
  if (!globalThis.__labdraftDailyQuota) {
    globalThis.__labdraftDailyQuota = new Map();
  }
  return globalThis.__labdraftDailyQuota;
}

type QuotaWindow = "day" | "month";
const QUOTA_TTL_MS: Record<QuotaWindow, number> = { day: 2 * 86_400_000, month: 32 * 86_400_000 };

/** Reads the current UTC bucket without consuming an allowance. */
export async function getQuotaCount(subject: string, window: QuotaWindow = "day"): Promise<number | null> {
  const day = utcDay();
  const bucket = window === "month" ? day.slice(0, 7) : day;
  const results = await kvPipeline([["GET", `quota:${subject}:${bucket}`]]);
  if (results) {
    const raw = results[0].result;
    const count = raw === null ? 0 : counterValue(raw);
    if (count !== null) return count;
  }

  if (distributedLimitsRequired) return null;
  const local = localQuotaStore().get(subject);
  if (!local || local.day !== bucket) return 0;
  return local.count;
}

// Keep admission and expiry together, including when two instances finish at once.
const INCREMENT_QUOTA = `
local current = tonumber(redis.call('GET', KEYS[1]) or '0')
local amount = tonumber(ARGV[1])
if current + amount > tonumber(ARGV[2]) then return 0 end
local next = redis.call('INCRBY', KEYS[1], amount)
redis.call('PEXPIRE', KEYS[1], ARGV[3])
return next
`;

/** Returns the new total, zero at the cap, or null when a required store is unavailable. */
export async function incrementQuota(
  subject: string,
  amount = 1,
  max = Number.MAX_SAFE_INTEGER,
  window: QuotaWindow = "day"
): Promise<number | null> {
  const day = utcDay();
  const bucket = window === "month" ? day.slice(0, 7) : day;
  const key = `quota:${subject}:${bucket}`;
  const results = await kvPipeline([["EVAL", INCREMENT_QUOTA, 1, key, amount, max, QUOTA_TTL_MS[window]]]);
  const count = results?.[0].result;
  if (typeof count === "number" && Number.isSafeInteger(count) && count >= 0) return count;
  if (distributedLimitsRequired) return null;

  const store = localQuotaStore();
  const existing = store.get(subject);
  const next = amount + (existing?.day === bucket ? existing.count : 0);
  if (next > max) return 0;
  if (store.size >= 10_000 && !existing) {
    for (const [oldSubject, value] of store) {
      if (value.day !== day && value.day !== day.slice(0, 7)) store.delete(oldSubject);
    }
    if (store.size >= 10_000) return null;
  }
  store.set(subject, { day: bucket, count: next });
  return next;
}
