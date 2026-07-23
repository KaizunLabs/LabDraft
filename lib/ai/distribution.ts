import { BULK_CONFIG, TASK_ROUTING, type ProviderId, type TaskType } from "@/lib/ai/config";
import { isHealthy } from "@/lib/ai/health";
import { getProvider, resolveChain } from "@/lib/ai/registry";

/**
 * Work-splitting for bulk (multi-practical) jobs.
 *
 * The problem: sending every practical of a 12-item manual to the same
 * provider drains that one provider's daily quota and serialises the whole
 * job behind its rate limit. Spreading the items across providers draws on
 * four separate quotas instead of one.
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
 * the remainder across NVIDIA/Gemini/OpenRouter automatically.
 *
 * Setting PREFER_SINGLE_MODEL_WHEN_HEALTHY=false opts into fanning out
 * immediately for any job at or above the threshold, trading voice
 * consistency for speed and quota headroom.
 *
 * This module only CHOOSES a provider. It never bypasses the rate limit,
 * concurrency cap, duplicate detection or daily budget in
 * lib/api-security.ts — those run before any of this is reached.
 */

export type BulkContext = {
  /** 0-based position of this practical within its job. */
  index: number;
  /** Total practicals in the job. */
  total: number;
};

/**
 * Whether a job of `total` practicals should be spread across providers.
 *
 * Returns false for small jobs regardless of health — the failover chain
 * already handles those, and fanning out a 3-item job buys nothing while
 * costing voice consistency.
 */
export function shouldDistribute(total: number, task: TaskType = "default"): boolean {
  if (total < BULK_CONFIG.distributeThreshold) return false;

  const chain = resolveChain(task);
  // Nothing to spread across.
  if (chain.length < 2) return false;

  if (!BULK_CONFIG.preferSingleModelWhenHealthy) return true;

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
 */
export function pickDistributedProvider(
  bulk: BulkContext | undefined,
  task: TaskType = "default"
): ProviderId | undefined {
  if (!bulk || bulk.total < 1) return undefined;
  if (!shouldDistribute(bulk.total, task)) return undefined;

  const chain = resolveChain(task);
  if (chain.length === 0) return undefined;

  const slot = ((bulk.index % chain.length) + chain.length) % chain.length;
  return chain[slot].id;
}
