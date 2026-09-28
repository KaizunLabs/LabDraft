/**
 * Job-level orchestration for a bulk practical run.
 *
 * The layer this fills in: until now a "bulk job" existed only as a for-loop
 * inside the React hook. Provider distribution was decided per REQUEST
 * (lib/ai/distribution.ts), but nothing above the request knew a job existed,
 * so three things were impossible to express:
 *
 *   1. Running practicals concurrently (Fast mode) — the loop was sequential
 *      and a fixed 4s sleep stood in for rate-limit awareness.
 *   2. Reassigning a practical that every provider refused — it was dropped
 *      into "failed" and waited for the user to click Retry.
 *   3. Recombining strictly by input position — results were sorted by
 *      practical NUMBER, which only matches input order while execution is
 *      sequential and the numbers happen to be sorted and unique.
 *
 * Deliberately pure: no React, no fetch, no DOM. The caller supplies `runOne`
 * and this module owns only scheduling, pacing, reassignment and ordering —
 * which is what makes all three testable without a network or a browser.
 *
 * IMPORTANT (honesty boundary): none of this creates quota. Reassignment moves
 * a practical to a provider that has not refused it yet; when every provider
 * is exhausted the item still fails and the job still reports it, so the
 * graceful "temporarily unavailable" path is reached exactly as before.
 */

import {
  DEFAULT_BULK_MODE,
  MAX_CHUNK_REASSIGNMENTS,
  MAX_CONCURRENT_REQUESTS,
  MINUTE_LIMIT,
  type BulkMode
} from "@/lib/bulk-limits";

/** One unit of work, tagged with its ORIGINAL position in the user's input.
 *  `index` is the recombine key and is never derived from the payload. */
export type BulkChunk<T> = {
  index: number;
  item: T;
};

export type ChunkOutcome<R> =
  | { ok: true; index: number; value: R; attempts: number }
  | { ok: false; index: number; error: string; attempts: number };

export type BulkRunSummary<R> = {
  /** Successes ONLY, ordered strictly by original index. */
  results: { index: number; value: R }[];
  /** Failures that survived every reassignment, ordered by original index. */
  failures: { index: number; error: string }[];
  /** True when the run stopped early because the caller aborted. */
  cancelled: boolean;
};

/** Preserve an API failure's status so the runner does not send an invalid
 * request to another provider after the server has already rejected it. */
export class BulkRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export function isNonRetryableBulkRequestError(error: unknown): boolean {
  return error instanceof BulkRequestError &&
    ((error.status >= 400 && error.status < 500 && error.status !== 429) || error.status === 503);
}

/** What `runOne` is told about this particular try. */
export type RunAttemptContext = {
  index: number;
  total: number;
  mode: BulkMode;
  /** 0 on the first try, incremented for each reassignment. Passed through to
   *  the server as `bulkAttempt`, where it shifts the provider slot. */
  attempt: number;
};

export type BulkRunOptions<T, R> = {
  chunks: BulkChunk<T>[];
  mode: BulkMode;
  /** Performs the work for one chunk. Must reject on failure. */
  runOne: (item: T, context: RunAttemptContext) => Promise<R>;
  /** Called as each chunk settles, for progress UI. `completed` counts
   *  settled chunks (success or final failure), never attempts. */
  onSettled?: (outcome: ChunkOutcome<R>, completed: number, total: number) => void;
  /** Called when a chunk succeeds, so the caller can persist incrementally
   *  rather than waiting for the whole job. Receives the ordered-so-far list. */
  onResult?: (ordered: { index: number; value: R }[]) => void;
  /** Called with `true` when a worker is holding off to stay under the
   *  per-minute limit, and `false` once it resumes. Exists so the UI can keep
   *  showing the "pausing briefly between requests" state it showed when the
   *  pause was a fixed sleep — without it a paced job looks stalled. */
  onPacing?: (waiting: boolean) => void;
  /** Aborts the run. In-flight work is left to settle; nothing new starts. */
  signal?: AbortSignal;
  /** True when a rejection should NOT be retried (e.g. the user cancelled).
   *  Defaults to treating everything as retryable. */
  isFatal?: (error: unknown) => boolean;
  /** Injected for tests; defaults to a real timer. */
  sleep?: (ms: number) => Promise<void>;
  /** Injected for tests; defaults to Date.now. */
  now?: () => number;
  /** Overrides the mode-derived pool size. Tests only. */
  concurrency?: number;
  /** Overrides MAX_CHUNK_REASSIGNMENTS. Tests only. */
  maxReassignments?: number;
};

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  return typeof error === "string" ? error : "Unknown error";
}

/**
 * Sliding-window pacer that keeps a job under a per-minute request ceiling.
 *
 * Concurrency alone does NOT bound request rate: three workers finishing in
 * two seconds each will issue ~90 requests a minute against a limit of 10. So
 * the pool is gated by this as well — before each request a worker takes a
 * slot, and when the window is full it WAITS for the oldest timestamp to age
 * out rather than firing and collecting a 429.
 *
 * Backing off instead of erroring is the point: a 429 mid-job costs a wasted
 * round-trip and a retry, while waiting costs exactly the time we would have
 * had to wait anyway.
 */
export function createRatePacer(options?: {
  limit?: number;
  windowMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  /** Fraction of the limit to actually use, leaving room for the retries and
   *  parse-route calls that share the same per-IP budget. */
  headroom?: number;
}) {
  const limit = options?.limit ?? MINUTE_LIMIT;
  const windowMs = options?.windowMs ?? 60_000;
  const now = options?.now ?? Date.now;
  const sleep = options?.sleep ?? defaultSleep;
  // Never below 1, or a job could never start.
  const effectiveLimit = Math.max(1, Math.floor(limit * (options?.headroom ?? 0.8)));

  /** Timestamps of requests issued inside the current window. */
  let issued: number[] = [];

  function prune(at: number) {
    const cutoff = at - windowMs;
    issued = issued.filter((t) => t > cutoff);
  }

  return {
    /** Blocks until issuing a request keeps the job inside the ceiling, then
     *  records it. Returns how long it waited, for observability. */
    async take(): Promise<number> {
      let waited = 0;
      // Forward-progress guard. `sleep` and `now` are injectable, and a sleep
      // that resolves without advancing the clock (a stub, a suspended tab
      // whose timers are throttled to zero) would otherwise spin this loop
      // hot forever. After a few fruitless passes the oldest entry is evicted
      // by hand so the caller always makes progress — the pacer is a courtesy
      // to the server, never a correctness barrier, and the server's own limit
      // is still the thing that actually enforces the ceiling.
      let spins = 0;
      for (;;) {
        const at = now();
        prune(at);
        if (issued.length < effectiveLimit) {
          issued.push(at);
          return waited;
        }
        if (++spins > 5) {
          issued.shift();
          continue;
        }
        // Wait exactly long enough for the oldest request to leave the window,
        // plus a small margin so a clock-edge race doesn't spin.
        const oldest = issued[0];
        const wait = Math.max(50, oldest + windowMs - at + 50);
        waited += wait;
        await sleep(wait);
      }
    },
    /** Current window occupancy — surfaced for progress copy ("waiting for
     *  rate limit") and asserted in tests. */
    inWindow(): number {
      prune(now());
      return issued.length;
    },
    limit: effectiveLimit
  };
}

export type RatePacer = ReturnType<typeof createRatePacer>;

/**
 * Runs every chunk, reassigning failures and recombining strictly by index.
 *
 * Accurate mode runs one chunk at a time (a single voice is the product of a
 * single model working through the manual in order). Fast mode runs up to
 * BULK_CONFIG.concurrency chunks in flight — capped at the server's own per-IP
 * concurrency limit, and additionally paced under the per-minute ceiling.
 *
 * Ordering is a property of the RESULT, not of execution: workers may finish
 * in any order, and the returned arrays are sorted by the chunk's original
 * index at the end. Practical N always lands at position N regardless of which
 * provider produced it or when.
 */
export async function runBulkJob<T, R>(options: BulkRunOptions<T, R>): Promise<BulkRunSummary<R>> {
  const {
    chunks,
    mode = DEFAULT_BULK_MODE,
    runOne,
    onSettled,
    onResult,
    onPacing,
    signal,
    isFatal,
    sleep = defaultSleep,
    now = Date.now
  } = options;

  const maxReassignments = options.maxReassignments ?? MAX_CHUNK_REASSIGNMENTS;
  // Accurate is sequential by definition — the concurrency is Fast-mode only.
  // The pool matches the server's per-IP cap exactly: a larger one would only
  // manufacture 429s for the extra requests. (BULK_CONCURRENCY can lower the
  // server-side view of this, but it is an env var the browser cannot read, so
  // the client paces to the enforced ceiling and lets the server refuse the
  // rest if an operator has tightened it.)
  const concurrency = options.concurrency ?? (mode === "fast" ? MAX_CONCURRENT_REQUESTS : 1);

  const pacer = createRatePacer({ now, sleep });

  const total = chunks.length;
  const succeeded = new Map<number, R>();
  const failed = new Map<number, string>();
  let settled = 0;
  let cancelled = false;

  /** Successes so far, in original-index order. Rebuilt per commit rather
   *  than appended to, so the caller can never observe an out-of-order list
   *  even mid-run under concurrency. */
  function orderedResults(): { index: number; value: R }[] {
    return [...succeeded.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([index, value]) => ({ index, value }));
  }

  /** Shared cursor: every worker pulls the next unclaimed chunk, so a slow
   *  provider on one chunk never blocks the others (which a fixed
   *  chunk-per-worker split would). */
  let cursor = 0;

  async function worker() {
    for (;;) {
      if (signal?.aborted) {
        cancelled = true;
        return;
      }
      const position = cursor++;
      if (position >= total) return;
      const chunk = chunks[position];

      let lastError = "Unknown error";
      let attempts = 0;

      // attempt 0 is the first try; each further pass is a reassignment to a
      // different provider slot (see pickDistributedProvider / the `attempt`
      // offset). Bounded — reassignment cannot manufacture quota.
      for (let attempt = 0; attempt <= maxReassignments; attempt++) {
        if (signal?.aborted) {
          cancelled = true;
          lastError = "Cancelled before generation";
          break;
        }
        attempts = attempt + 1;
        // Surface the wait rather than letting the job look stalled: the
        // pacer is where the old fixed inter-request sleep now lives.
        if (pacer.inWindow() >= pacer.limit) onPacing?.(true);
        const waited = await pacer.take();
        if (waited > 0) onPacing?.(false);
        if (signal?.aborted) {
          cancelled = true;
          lastError = "Cancelled before generation";
          break;
        }
        try {
          const value = await runOne(chunk.item, {
            index: chunk.index,
            total,
            mode,
            attempt
          });
          succeeded.set(chunk.index, value);
          lastError = "";
          break;
        } catch (error) {
          lastError = messageOf(error);
          // A cancel (or anything else the caller calls fatal) must not burn
          // the reassignment budget — there is nothing to reassign to.
          if (isFatal?.(error)) {
            cancelled = cancelled || Boolean(signal?.aborted);
            break;
          }
        }
      }

      settled += 1;
      if (lastError === "") {
        const ordered = orderedResults();
        onResult?.(ordered);
        onSettled?.({ ok: true, index: chunk.index, value: succeeded.get(chunk.index)!, attempts }, settled, total);
      } else {
        failed.set(chunk.index, lastError);
        onSettled?.({ ok: false, index: chunk.index, error: lastError, attempts }, settled, total);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, total || 1)) }, worker));

  return {
    // Strict recombine: sorted by the chunk's ORIGINAL index, never by
    // completion order and never by any value inside the payload.
    results: orderedResults(),
    failures: [...failed.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([index, error]) => ({ index, error })),
    cancelled
  };
}
