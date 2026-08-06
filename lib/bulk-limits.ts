/**
 * Limits and mode contract shared by the bulk generation server routes and
 * the client UI.
 *
 * Split out of lib/api-security.ts so the browser can read these numbers
 * without importing that module — api-security pulls in lib/ai/client (the
 * provider gateway), which has no business in a client bundle.
 *
 * The limits are still ENFORCED server-side only, in lib/api-security.ts and
 * both parse routes. The client imports them to display the limit and to PACE
 * itself, never to decide whether a request is allowed: a client that lies
 * about any of this changes nothing about what the server permits.
 */
export const MAX_BULK_PRACTICALS = 20;

/**
 * Per-IP request ceilings. Defined here rather than in api-security so the
 * bulk runner can pace itself *below* the same numbers the server enforces —
 * previously the client's fixed 4s sleep was an unexplained magic constant
 * that happened to sit under a limit it could not see.
 */
export const MINUTE_LIMIT = 10;
export const HOUR_LIMIT = 150;

/**
 * Simultaneous in-flight requests per IP. The bulk runner's Fast-mode pool is
 * capped at exactly this — the server rejects the (N+1)th concurrently, so a
 * larger pool would only manufacture 429s.
 */
export const MAX_CONCURRENT_REQUESTS = 3;

/**
 * Whether a bulk job optimises for one consistent authorial voice or for
 * wall-clock speed. Chosen per job by the user, sent with every practical's
 * request, and resolved into a routing decision in lib/ai/distribution.ts.
 *
 * This is a REQUEST-level intent. The operator-level defaults
 * (BULK_DISTRIBUTE_THRESHOLD, PREFER_SINGLE_MODEL_WHEN_HEALTHY) still decide
 * what happens when no mode is sent — every caller that predates this field
 * keeps its exact previous behaviour.
 */
export const BULK_MODES = ["accurate", "fast"] as const;
export type BulkMode = (typeof BULK_MODES)[number];

/** Default for a new bulk job: a consistent voice matters more to a lab
 *  manual than shaving minutes off a job that already runs unattended. */
export const DEFAULT_BULK_MODE: BulkMode = "accurate";

export function isBulkMode(value: unknown): value is BulkMode {
  return typeof value === "string" && (BULK_MODES as readonly string[]).includes(value);
}

/**
 * How many times one practical may be re-assigned to a different provider
 * before the job gives up on it.
 *
 * Each reassignment shifts the round-robin slot by one (see
 * pickDistributedProvider), so a chunk that failed on Gemini is deliberately
 * handed to the next healthy provider rather than retried into the same wall.
 * Bounded because reassignment cannot manufacture quota: once every provider
 * has declined, more attempts only add latency to a job that is going to
 * report the failure anyway.
 */
export const MAX_CHUNK_REASSIGNMENTS = 2;

/**
 * Everything the routing layer learns about one practical's place in its job.
 *
 * Declared in this leaf module rather than in lib/ai/distribution.ts because
 * three layers need the same shape — the validated request (api-security), the
 * AI call options (lib/ai/types), and the routing decision itself — and
 * defining it next to the router would make lib/ai/types import
 * lib/ai/distribution, closing a type cycle back through the registry.
 *
 * Every field is advisory. Nothing here can widen a quota, raise a limit, or
 * make a request succeed that would otherwise be refused; it only steers WHICH
 * provider is tried first.
 */
export type BulkJobContext = {
  /** 0-based position of this practical within its job. */
  index: number;
  /** Total practicals in the job. */
  total: number;
  /** The job's explicit Accurate/Fast intent. Absent for callers that predate
   *  modes, which keeps the env-configured behaviour. */
  mode?: BulkMode;
  /** Which reassignment round this is for THIS practical. 0 is the first try;
   *  each increment shifts the provider slot so a failed chunk is handed to a
   *  different provider rather than retried into the same wall. */
  attempt?: number;
};
