import type { BulkProgressState } from "@/hooks/useBulkPracticalGeneration";

/**
 * Per-row status for the bulk queue.
 *
 * In a .ts module rather than inside BulkQueue.tsx so it can be tested —
 * Vitest cannot transform .tsx here (tsconfig sets `jsx: "preserve"`, which
 * Next requires).
 *
 * Structural on purpose: the programming flow labels an item `aim` and the
 * general flow `title`, and their result types differ entirely. Callers
 * normalise to numbers and this stays shared.
 */
export type QueueItem = { number: number; label: string };

export type ItemStatus = "queued" | "generating" | "done" | "failed";

/**
 * Order matters. Failed is checked before done because a retried item can
 * appear in both collections, and the failure is the state the user needs to
 * act on. Done is checked before generating so a completed row does not flash
 * back to "generating" when `progress.current` lands on its index during a
 * retry pass.
 */
export function statusOf(
  item: QueueItem,
  index: number,
  progress: BulkProgressState,
  doneNumbers: ReadonlySet<number>,
  failedNumbers: ReadonlySet<number>,
  generating: boolean
): ItemStatus {
  if (failedNumbers.has(item.number)) return "failed";
  if (doneNumbers.has(item.number)) return "done";
  // `progress.current` is 1-based and points at the row being worked on, so it
  // is compared against index + 1 — not index.
  if (generating && progress && progress.current - 1 === index) return "generating";
  return "queued";
}
