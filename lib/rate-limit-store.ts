import { createHash } from "crypto";

/**
 * Redis-backed counters for rate limiting, duplicate suppression, concurrency
 * caps, and the daily AI spend guard — so limits hold across serverless
 * instances instead of resetting per warm lambda.
 *
 * Speaks the Upstash REST protocol over fetch (Vercel KV uses the same
 * protocol), so no SDK is needed. When no store is configured, callers fall
 * back to the in-memory implementation in api-security.ts — per-instance
 * protection only, fine for dev/single-instance self-hosting.
 */

const KV_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const KV_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

export const kvConfigured = Boolean(KV_URL && KV_TOKEN);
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
    "[LabDraft] No Redis/KV store configured (UPSTASH_REDIS_REST_URL / KV_REST_API_URL). " +
      "Rate limits are per-instance only and will not hold across serverless instances."
  );
}

type PipelineResult = { result: unknown }[] | null;

/** Runs commands atomically-enough in one round trip. Returns null when the
 *  store is unconfigured or unreachable — callers treat that as "fall back". */
async function kvPipeline(commands: (string | number)[][]): Promise<PipelineResult> {
  if (!kvConfigured) return null;
  try {
    const res = await fetch(`${KV_URL}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${KV_TOKEN}`, "Content-Type": "application/json" },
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
  const minuteCount = Number(results[0].result);
  const hourCount = Number(results[2].result);
  if (!Number.isFinite(minuteCount) || !Number.isFinite(hourCount) ||
    minuteCount < 1 || hourCount < 1) return null;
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
  return results[0]?.result === null;
}

/** Slot TTL bounds leakage if a crash skips release (generation caps at ~60s). */
const CONCURRENT_TTL_MS = 120_000;

export async function kvTryAcquireConcurrent(
  ip: string,
  max: number
): Promise<{ acquired: boolean } | null> {
  const key = `cc:${ip}`;
  const results = await kvPipeline([
    ["INCR", key],
    ["PEXPIRE", key, CONCURRENT_TTL_MS]
  ]);
  if (!results) return null;
  const count = Number(results[0].result);
  if (!Number.isFinite(count) || count < 1) return null;
  if (count > max) {
    await kvPipeline([["DECR", key]]);
    return { acquired: false };
  }
  return { acquired: true };
}

export async function kvReleaseConcurrent(ip: string): Promise<void> {
  const key = `cc:${ip}`;
  const results = await kvPipeline([["DECR", key]]);
  const after = Number(results?.[0]?.result ?? 0);
  // Repair negative drift (e.g. release after the safety TTL already fired).
  if (results && after < 0) {
    await kvPipeline([["DEL", key]]);
  }
}

/** Global daily cap on LLM calls so a scripted abuser can't run up the AI
 *  bill overnight. Counts requests (not tokens) — coarse but sufficient. */
const DAILY_BUDGET = Number(process.env.AI_DAILY_REQUEST_BUDGET) || 2000;

// In-memory fallback so self-hosted/dev still gets a per-instance ceiling.
declare global {
  // eslint-disable-next-line no-var
  var __labdraftDailySpend: { day: string; count: number } | undefined;
}

function utcDay(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function checkDailyBudget(): Promise<{ ok: true } | { ok: false; reason: "exhausted" | "unavailable" }> {
  const day = utcDay();
  const results = await kvPipeline([
    ["INCR", `spend:${day}`],
    ["PEXPIRE", `spend:${day}`, 172_800_000]
  ]);
  if (results) {
    const count = Number(results[0].result);
    if (Number.isFinite(count) && count >= 1) {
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
 * Per-subject daily quota counters, used for the guest tier.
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

function quotaKey(subject: string): string {
  return `quota:${subject}:${utcDay()}`;
}

/** Current count for today, without consuming any allowance. */
export async function getDailyQuotaCount(subject: string): Promise<number> {
  const results = await kvPipeline([["GET", quotaKey(subject)]]);
  if (results) {
    return Number(results[0]?.result ?? 0) || 0;
  }

  const local = localQuotaStore().get(subject);
  if (!local || local.day !== utcDay()) return 0;
  return local.count;
}

/**
 * Consumes `amount` of today's allowance and returns the new total.
 *
 * TTL is set to 48h rather than "until midnight" so a key written just before
 * a UTC day boundary cannot expire while still being the current day's
 * counter; the key name already carries the date, so a stale key is simply
 * never read again.
 */
export async function incrementDailyQuota(subject: string, amount = 1): Promise<number> {
  const key = quotaKey(subject);
  const results = await kvPipeline([
    ["INCRBY", key, amount],
    ["PEXPIRE", key, 172_800_000]
  ]);
  if (results) {
    return Number(results[0]?.result ?? 0) || 0;
  }

  const store = localQuotaStore();
  const day = utcDay();
  const existing = store.get(subject);
  const next =
    existing && existing.day === day
      ? { day, count: existing.count + amount }
      : { day, count: amount };
  store.set(subject, next);

  // Bound the in-memory map so a long-lived instance facing many distinct
  // subjects cannot grow without limit. The KV path is the real one in
  // production; this only has to be safe.
  if (store.size > 10_000) {
    for (const [key2, value] of store) {
      if (value.day !== day) store.delete(key2);
    }
  }

  return next.count;
}
