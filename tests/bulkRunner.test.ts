import { describe, expect, it, vi } from "vitest";
import { BulkRequestError, createRatePacer, isNonRetryableBulkRequestError, runBulkJob, type BulkChunk } from "@/lib/practicals/bulk-runner";
import { MAX_CHUNK_REASSIGNMENTS, MAX_CONCURRENT_REQUESTS, MINUTE_LIMIT } from "@/lib/bulk-limits";

/**
 * Job-level guarantees for a bulk run: a failed chunk is reassigned to a
 * different provider rather than dropped, the recombine is strictly by the
 * chunk's ORIGINAL index whatever order the workers finish in, and Fast mode's
 * concurrency stays under both the per-IP concurrency cap and the per-minute
 * rate limit.
 *
 * Pure module, so no network and no React: `runOne` is supplied by the test.
 */

function chunksOf(count: number): BulkChunk<number>[] {
  return Array.from({ length: count }, (_, index) => ({ index, item: index }));
}

/** Sleep that resolves immediately but still yields, so concurrency is real
 *  without the tests taking real seconds. */
const fastSleep = () => Promise.resolve();

describe("ordered recombine", () => {
  it("returns results by original index even when workers finish out of order", async () => {
    // Deliberately inverted: later chunks resolve FIRST, so anything relying
    // on completion order would come back reversed.
    const summary = await runBulkJob<number, string>({
      chunks: chunksOf(6),
      mode: "fast",
      sleep: fastSleep,
      runOne: async (item) => {
        await new Promise((r) => setTimeout(r, (6 - item) * 5));
        return `practical-${item}`;
      }
    });

    expect(summary.results.map((r) => r.index)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(summary.results.map((r) => r.value)).toEqual([
      "practical-0",
      "practical-1",
      "practical-2",
      "practical-3",
      "practical-4",
      "practical-5"
    ]);
  });

  it("keeps position N at index N when a middle chunk is slowest", async () => {
    const summary = await runBulkJob<number, number>({
      chunks: chunksOf(5),
      mode: "fast",
      sleep: fastSleep,
      runOne: async (item) => {
        // Chunk 2 finishes dead last.
        await new Promise((r) => setTimeout(r, item === 2 ? 40 : 1));
        return item * 10;
      }
    });

    expect(summary.results).toEqual([
      { index: 0, value: 0 },
      { index: 1, value: 10 },
      { index: 2, value: 20 },
      { index: 3, value: 30 },
      { index: 4, value: 40 }
    ]);
  });

  it("hands the caller an already-ordered list on every incremental commit", async () => {
    const commits: number[][] = [];
    await runBulkJob<number, number>({
      chunks: chunksOf(5),
      mode: "fast",
      sleep: fastSleep,
      runOne: async (item) => {
        await new Promise((r) => setTimeout(r, (5 - item) * 4));
        return item;
      },
      onResult: (ordered) => commits.push(ordered.map((r) => r.index))
    });

    // A mid-run refresh restores whatever the last commit held, so no commit
    // may ever be out of order — not just the final one.
    for (const commit of commits) {
      expect(commit).toEqual([...commit].sort((a, b) => a - b));
    }
  });
});

describe("chunk reassignment", () => {
  it("retains all ten identities across an initial 5/10 run and a failed-only retry", async () => {
    const initial = await runBulkJob<number, string>({
      chunks: chunksOf(10),
      mode: "fast",
      sleep: fastSleep,
      maxReassignments: 0,
      runOne: async (item) => {
        if ([0, 1, 4, 5, 9].includes(item)) throw new Error(`mock failure ${item + 1}`);
        return `practical-${item + 1}`;
      }
    });

    expect(initial.results.map((entry) => entry.index + 1)).toEqual([3, 4, 7, 8, 9]);
    expect(initial.failures.map((entry) => entry.index + 1)).toEqual([1, 2, 5, 6, 10]);

    const retried = await runBulkJob<number, string>({
      chunks: initial.failures.map(({ index }) => ({ index, item: index })),
      mode: "fast",
      sleep: fastSleep,
      runOne: async (item) => `practical-${item + 1}`
    });
    const final = [...initial.results, ...retried.results].sort((a, b) => a.index - b.index);

    expect(final.map((entry) => entry.index + 1)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(final.map((entry) => entry.value)).toEqual(
      Array.from({ length: 10 }, (_, index) => `practical-${index + 1}`)
    );
  });

  it("retries a failed chunk on a different provider slot and still produces it", async () => {
    const attemptsSeen: number[] = [];
    const summary = await runBulkJob<number, string>({
      chunks: chunksOf(6),
      mode: "fast",
      sleep: fastSleep,
      runOne: async (item, context) => {
        if (item === 4) {
          attemptsSeen.push(context.attempt);
          // Practical 5 (0-based index 4) fails its first assignment.
          if (context.attempt === 0) throw new Error("provider refused");
        }
        return `ok-${item}`;
      }
    });

    // Reassigned, not dropped: it comes back, and at its original position.
    expect(summary.failures).toEqual([]);
    expect(summary.results).toHaveLength(6);
    expect(summary.results[4]).toEqual({ index: 4, value: "ok-4" });
    // The retry was told it was a LATER attempt, which is what shifts the
    // provider slot server-side.
    expect(attemptsSeen).toEqual([0, 1]);
  });

  it("walks the whole reassignment budget before giving up", async () => {
    let tries = 0;
    const summary = await runBulkJob<number, string>({
      chunks: chunksOf(1),
      mode: "fast",
      sleep: fastSleep,
      runOne: async () => {
        tries++;
        throw new Error("every provider refused");
      }
    });

    expect(tries).toBe(MAX_CHUNK_REASSIGNMENTS + 1);
    // Honesty boundary: reassignment does not manufacture quota. When every
    // provider is exhausted the item still fails and the job still says so.
    expect(summary.results).toEqual([]);
    expect(summary.failures).toEqual([{ index: 0, error: "every provider refused" }]);
  });

  it("reports a surviving failure without disturbing its neighbours' order", async () => {
    const summary = await runBulkJob<number, string>({
      chunks: chunksOf(5),
      mode: "fast",
      sleep: fastSleep,
      runOne: async (item) => {
        if (item === 2) throw new Error("dead");
        return `ok-${item}`;
      }
    });

    expect(summary.results.map((r) => r.index)).toEqual([0, 1, 3, 4]);
    expect(summary.failures).toEqual([{ index: 2, error: "dead" }]);
  });

  it("does not burn the reassignment budget on a fatal error", async () => {
    let tries = 0;
    const summary = await runBulkJob<number, string>({
      chunks: chunksOf(1),
      mode: "fast",
      sleep: fastSleep,
      isFatal: (e) => e instanceof Error && e.message === "cancelled",
      runOne: async () => {
        tries++;
        throw new Error("cancelled");
      }
    });

    // Nothing to reassign to when the user has walked away.
    expect(tries).toBe(1);
    expect(summary.failures).toHaveLength(1);
  });

  it("does not reassign rejected aims or exhausted capacity, but retries a temporary rate limit", async () => {
    const attempts = [0, 0, 0];
    const summary = await runBulkJob<number, number>({
      chunks: chunksOf(3),
      mode: "accurate",
      sleep: fastSleep,
      isFatal: isNonRetryableBulkRequestError,
      runOne: async (item) => {
        attempts[item]++;
        if (item === 0) throw new BulkRequestError("Aim is too long", 400);
        if (item === 2) throw new BulkRequestError("Free providers are at capacity", 503);
        if (attempts[item] === 1) throw new BulkRequestError("Please wait", 429);
        return item;
      }
    });
    expect(attempts).toEqual([1, 2, 1]);
    expect(summary.failures).toEqual([
      { index: 0, error: "Aim is too long" },
      { index: 2, error: "Free providers are at capacity" }
    ]);
    expect(summary.results).toEqual([{ index: 1, value: 1 }]);
  });
});

describe("mode decides concurrency", () => {
  it("accurate mode runs strictly one practical at a time", async () => {
    let inFlight = 0;
    let peak = 0;
    await runBulkJob<number, number>({
      chunks: chunksOf(6),
      mode: "accurate",
      sleep: fastSleep,
      runOne: async (item) => {
        inFlight++;
        peak = Math.max(peak, inFlight);
        await new Promise((r) => setTimeout(r, 5));
        inFlight--;
        return item;
      }
    });

    // Single voice is the product of one model working through the manual in
    // order — concurrency is a Fast-mode-only behaviour.
    expect(peak).toBe(1);
  });

  it("fast mode runs several at once but never above the server's cap", async () => {
    let inFlight = 0;
    let peak = 0;
    // Virtual clock: 12 chunks exceed the paced per-minute allowance, so the
    // pacer would otherwise wait real minutes here.
    let clock = 0;
    await runBulkJob<number, number>({
      chunks: chunksOf(12),
      mode: "fast",
      now: () => clock,
      sleep: async (ms) => {
        clock += ms;
      },
      runOne: async (item) => {
        inFlight++;
        peak = Math.max(peak, inFlight);
        await new Promise((r) => setTimeout(r, 5));
        inFlight--;
        return item;
      }
    });

    expect(peak).toBeGreaterThan(1);
    // Above this the server rejects the extra requests, so a bigger pool would
    // only manufacture 429s.
    expect(peak).toBeLessThanOrEqual(MAX_CONCURRENT_REQUESTS);
  });

  it("stops starting new chunks once aborted", async () => {
    const controller = new AbortController();
    let started = 0;
    const summary = await runBulkJob<number, number>({
      chunks: chunksOf(10),
      mode: "fast",
      sleep: fastSleep,
      signal: controller.signal,
      runOne: async (item) => {
        started++;
        if (started >= 3) controller.abort();
        return item;
      }
    });

    expect(summary.cancelled).toBe(true);
    expect(started).toBeLessThan(10);
  });
});

describe("rate pacing", () => {
  it("holds the job under the per-minute ceiling instead of erroring", async () => {
    let clock = 0;
    const waits: number[] = [];
    const pacer = createRatePacer({
      now: () => clock,
      sleep: async (ms) => {
        waits.push(ms);
        clock += ms;
      }
    });

    // Fill the window, then ask for one more.
    for (let i = 0; i < pacer.limit; i++) await pacer.take();
    expect(pacer.inWindow()).toBe(pacer.limit);

    await pacer.take();

    // It backed off rather than firing into a 429.
    expect(waits.length).toBeGreaterThan(0);
    expect(clock).toBeGreaterThan(0);
  });

  it("leaves headroom below the enforced limit for retries sharing the budget", async () => {
    const pacer = createRatePacer();
    expect(pacer.limit).toBeLessThan(MINUTE_LIMIT);
    expect(pacer.limit).toBeGreaterThanOrEqual(1);
  });

  it("lets requests through again once the window slides", async () => {
    let clock = 0;
    const pacer = createRatePacer({
      now: () => clock,
      sleep: async (ms) => {
        clock += ms;
      }
    });

    for (let i = 0; i < pacer.limit; i++) await pacer.take();
    clock += 61_000;
    expect(pacer.inWindow()).toBe(0);
  });

  it("paces a fast-mode job so 3 in flight cannot burn the minute budget", async () => {
    // The failure this guards: concurrency alone does NOT bound request rate.
    // Three workers finishing instantly would issue far more than MINUTE_LIMIT
    // requests in a minute if nothing gated them.
    let clock = 0;
    const issuedAt: number[] = [];
    const sleep = vi.fn(async (ms: number) => {
      clock += ms;
    });

    await runBulkJob<number, number>({
      chunks: chunksOf(20),
      mode: "fast",
      now: () => clock,
      sleep,
      runOne: async (item) => {
        issuedAt.push(clock);
        return item;
      }
    });

    // Every request timestamped; no 60s window may exceed the paced limit.
    const pacer = createRatePacer({ now: () => clock });
    for (const at of issuedAt) {
      const inWindow = issuedAt.filter((t) => t > at - 60_000 && t <= at).length;
      expect(inWindow).toBeLessThanOrEqual(pacer.limit);
    }
    // And it genuinely waited rather than firing everything at t=0.
    expect(sleep).toHaveBeenCalled();
  });
});
