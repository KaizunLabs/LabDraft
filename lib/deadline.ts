/**
 * A request-wide wall-clock deadline: one absolute point in time (epoch ms),
 * computed once at route entry and threaded through preflight, the AI
 * client, and every retry layer — so each one can check how much of the
 * route's execution budget is actually left before doing anything that
 * takes time, instead of assuming a fixed timeout still fits.
 */
export type Deadline = number;

/** Kept under `maxDuration` (60s on all four routes) to leave headroom for
 *  cold-start time already elapsed before this runs, plus response
 *  serialization on the way out. */
export const ROUTE_BUDGET_MS = 55_000;

export function createDeadline(budgetMs: number = ROUTE_BUDGET_MS): Deadline {
  return Date.now() + budgetMs;
}

export function remainingMs(deadline: Deadline): number {
  return deadline - Date.now();
}
