import { describe, expect, it } from "vitest";

import { statusOf, type QueueItem } from "@/components/generator/bulk-status";

/**
 * Per-row status for the bulk queue.
 *
 * The interesting cases are all about precedence and an off-by-one:
 * `progress.current` is 1-based and points at the row being worked on, so it
 * must be compared against index + 1. Getting that wrong marks the wrong row
 * as in-flight, which is invisible in a screenshot and obvious to a user
 * watching a twenty-item run.
 */
const item = (number: number): QueueItem => ({ number, label: `Practical ${number}` });
const none: ReadonlySet<number> = new Set();

describe("bulk queue item status", () => {
  it("marks a row queued before anything starts", () => {
    expect(statusOf(item(1), 0, null, none, none, false)).toBe("queued");
  });

  it("marks the in-flight row using the 1-based progress index", () => {
    const progress = { current: 3, total: 5, phase: "generating" as const };
    // current = 3 means the THIRD row, i.e. index 2.
    expect(statusOf(item(3), 2, progress, none, none, true)).toBe("generating");
    expect(statusOf(item(4), 3, progress, none, none, true)).toBe("queued");
    expect(statusOf(item(2), 1, progress, none, none, true)).toBe("queued");
  });

  it("does not mark anything generating when the run is not active", () => {
    const progress = { current: 3, total: 5, phase: "generating" as const };
    expect(statusOf(item(3), 2, progress, none, none, false)).toBe("queued");
  });

  it("marks completed rows done regardless of progress position", () => {
    const progress = { current: 2, total: 5, phase: "generating" as const };
    expect(statusOf(item(2), 1, progress, new Set([2]), none, true)).toBe("done");
  });

  it("prefers failed over done for a row that appears in both", () => {
    // A retried item can legitimately be in both collections; the failure is
    // the state the user needs to act on.
    expect(statusOf(item(7), 0, null, new Set([7]), new Set([7]), false)).toBe("failed");
  });

  it("keeps a done row done during a retry pass over its index", () => {
    const progress = { current: 1, total: 3, phase: "retrying" as const };
    expect(statusOf(item(1), 0, progress, new Set([1]), none, true)).toBe("done");
  });

  it("tracks status by practical number, not list position", () => {
    // Rows are sorted by number but numbers need not be contiguous.
    expect(statusOf(item(12), 0, null, new Set([12]), none, false)).toBe("done");
    expect(statusOf(item(12), 5, null, none, new Set([12]), false)).toBe("failed");
  });
});
