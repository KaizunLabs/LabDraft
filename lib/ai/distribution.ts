import { BULK_CONFIG, TASK_ROUTING, type ProviderId, type TaskType } from "@/lib/ai/config";
import { isHealthy } from "@/lib/ai/health";
import { getProvider, resolveChain } from "@/lib/ai/registry";
import type { BulkJobContext, BulkMode } from "@/lib/bulk-limits";

/**
 * Work-splitting for bulk (multi-practical) jobs.
 *
 * The problem: sending every practical of a 12-item manual to the same
 * provider drains that one provider's daily quota and serialises the whole
 * job behind its rate limit. Spreading the items across approved production
 * providers draws on their separate free-tier quotas instead of one.
 *
 * The counter-pressure: different models write with different voice, so a
 * fanned-out manual can read inconsistently between practicals. That is a
 * real quality cost, not a theoretical one.
 *
 * The resolution encoded here is adaptive rather than all-or-nothing:
 * a large job STAYS on the primary while the primary is healthy (consistent
 * voice), and fans out the moment the primary starts cooling — which is
 * exactly when quota and throughput stop being hypothetical. So a 12-item
 * job typically runs entirely on Groq until Groq rate-limits, then spreads
 * the remainder across Gemini/OpenRouter automatically.
 *
 * Setting PREFER_SINGLE_MODEL_WHEN_HEALTHY=false opts into fanning out
 * immediately for any job at or above the threshold, trading voice
 * consistency for speed and quota headroom.
 *
 * That env flag is the OPERATOR-level default. A bulk job may also carry an
 * explicit per-request `mode` (see lib/bulk-limits.ts), which overrides it for
 * that job only:
 *
 *   "accurate" — stay single-voice on the primary; fan out only if the primary
 *                is genuinely down, whatever the env flag says.
 *   "fast"     — fan out on SIZE alone once at/above the threshold, regardless
 *                of primary health.
 *   undefined  — env-driven, i.e. byte-for-byte the previous behaviour.
 *
 * This module only CHOOSES a provider. It never bypasses the rate limit,
 * concurrency cap, duplicate detection or daily budget in
 * lib/api-security.ts — those run before any of this is reached.
 */

/** Re-exported under its historical name so existing callers keep compiling;
 *  the shape itself now lives in lib/bulk-limits.ts (see the note there on why
 *  it cannot live next to the router). */
export type BulkContext = BulkJobContext;

/**
 * Whether a job of `total` practicals should be spread across providers.
 *
 * Returns false for small jobs regardless of health or mode — the failover
 * chain already handles those, and fanning out a 3-item job buys nothing
 * while costing voice consistency.
 */
export function shouldDistribute(
  total: number,
  task: TaskType = "default",
  mode?: BulkMode
): boolean {
  if (total < BULK_CONFIG.distributeThreshold) return false;

  const chain = resolveChain(task);
  // Nothing to spread across.
  if (chain.length < 2) return false;

  // Fast: size alone is the trigger. The user has explicitly accepted that
  // voice may vary between practicals in exchange for the job finishing
  // sooner, so primary health is not consulted at all.
  if (mode === "fast") return true;

  // Accurate: one voice for the whole manual. Fanning out is a genuine last
  // resort — only once the primary can no longer serve the job. This ignores
  // PREFER_SINGLE_MODEL_WHEN_HEALTHY=false on purpose: the user's per-job
  // choice outranks the operator's default for that job.
  // No mode supplied: fall through to the env-configured default below.
  if (mode === undefined && !BULK_CONFIG.preferSingleModelWhenHealthy) return true;

  // Primary still healthy: keep the job on one model for a consistent voice.
  // The instant it cools, this flips to true and the rest of the job fans out.
  //
  // Deliberately NOT `chain[0]` — resolveChain() has already dropped cooling
  // providers, so its head is by definition healthy and this would never fire.
  // The question is whether the CONFIGURED primary is healthy.
  const primary = configuredPrimary(task);
  return primary === undefined || !isHealthy(primary);
}

/** The highest-priority provider that actually has an API key, ignoring
 *  health. This is the one whose health decides whether a job fans out. */
function configuredPrimary(task: TaskType): ProviderId | undefined {
  const order = TASK_ROUTING[task] ?? TASK_ROUTING.default;
  return order.find((id) => getProvider(id)?.isConfigured());
}

/**
 * Round-robin provider for one practical of a distributed job, or undefined
 * when this job should not be distributed.
 *
 * Round-robin over the CURRENTLY healthy chain, so a provider that cools
 * mid-job simply stops receiving new items. The returned id is a preference
 * that the gateway pins to the head of the chain — the remaining providers
 * still follow as failover, so a pinned provider failing costs that one
 * practical, not the job.
 *
 * `bulk.attempt` offsets the slot, which is what makes job-level reassignment
 * real rather than nominal: practical 5 that failed on its first provider is
 * re-sent with attempt=1 and lands on the NEXT healthy provider instead of
 * being handed back to the one that just declined it. (The health tracker
 * usually has the failed provider cooling by then and resolveChain drops it
 * anyway — the offset is what guarantees a different slot even when it does
 * not, e.g. a one-off malformed response that did not trip the breaker.)
 */
export function pickDistributedProvider(
  bulk: BulkContext | undefined,
  task: TaskType = "default"
): ProviderId | undefined {
  if (!bulk || bulk.total < 1) return undefined;
  if (!shouldDistribute(bulk.total, task, bulk.mode)) return undefined;

  const chain = resolveChain(task);
  if (chain.length === 0) return undefined;

  const offset = Number.isInteger(bulk.attempt) ? (bulk.attempt as number) : 0;
  const slot = (((bulk.index + offset) % chain.length) + chain.length) % chain.length;
  return chain[slot].id;
}

/**
 * Provider preference for a bulk practical in ACCURATE mode that is being
 * reassigned after a failure.
 *
 * Accurate deliberately returns undefined from pickDistributedProvider while
 * the primary is healthy — that is the whole point of the mode. But a
 * practical the chain has already refused still deserves a different starting
 * provider on its retry, so this offsets from the head of the healthy chain by
 * the attempt number. Returns undefined on the first attempt (nothing has
 * failed yet, so the plain priority chain is correct) and whenever there is
 * nothing to move to.
 */
export function pickReassignedProvider(
  bulk: BulkContext | undefined,
  task: TaskType = "default"
): ProviderId | undefined {
  if (!bulk) return undefined;
  const attempt = Number.isInteger(bulk.attempt) ? (bulk.attempt as number) : 0;
  if (attempt <= 0) return undefined;

  const chain = resolveChain(task);
  if (chain.length < 2) return undefined;

  return chain[attempt % chain.length].id;
}
