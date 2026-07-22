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
    return (await res.json()) as { result: unknown }[];
  } catch (err) {
    console.error("[LabDraft] KV pipeline failed:", err instanceof Error ? err.message : err);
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
  const minuteCount = Number(results[0]?.result ?? 0);
  const hourCount = Number(results[2]?.result ?? 0);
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
  const count = Number(results[0]?.result ?? 0);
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

export async function checkDailyBudget(): Promise<{ ok: true } | { ok: false }> {
  const day = utcDay();
  const results = await kvPipeline([
    ["INCR", `spend:${day}`],
    ["PEXPIRE", `spend:${day}`, 172_800_000]
  ]);
  if (results) {
    return Number(results[0]?.result ?? 0) > DAILY_BUDGET ? { ok: false } : { ok: true };
  }
  // Store unavailable — per-instance counter is better than nothing.
  const local = globalThis.__labdraftDailySpend;
  if (!local || local.day !== day) {
    globalThis.__labdraftDailySpend = { day, count: 1 };
    return { ok: true };
  }
  local.count += 1;
  return local.count > DAILY_BUDGET ? { ok: false } : { ok: true };
}
