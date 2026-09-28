import { describe, expect, it } from "vitest";

import { bulkPanelHeading, summarizeBulkCompletion } from "@/lib/practicals/bulk-completion";

const requested = Array.from({ length: 10 }, (_, index) => ({ number: index + 1 }));

describe("bulk completion invariant", () => {
  it("reports a partial manifest when only practicals 3, 4, 7, 8, and 9 succeeded", () => {
    const results = [3, 4, 7, 8, 9].map((practicalNumber) => ({ practicalNumber }));
    const failures = [1, 2, 5, 6, 10].map((number) => ({ number }));

    expect(summarizeBulkCompletion(requested, results, failures)).toEqual({
      requested: 10,
      succeeded: 5,
      generated: 5,
      manual: 0,
      completed: 5,
      failed: 5,
      pending: 0,
      complete: false,
      failedNumbers: [1, 2, 5, 6, 10],
      pendingNumbers: []
    });
  });

  it("does not present an in-flight pending manifest as failed or export-ready", () => {
    const state = summarizeBulkCompletion(requested, [], []);

    expect(state).toMatchObject({ requested: 10, failed: 0, pending: 10, complete: false });
    expect(bulkPanelHeading(state, true)).toBe("Generating your lab manual");
    expect(bulkPanelHeading(state, false)).toBe("Partial manual ready to export");
  });

  it("preserves identity while failed-only retry is in flight", () => {
    const results = [3, 4, 7, 8, 9].map((practicalNumber) => ({ practicalNumber }));

    expect(summarizeBulkCompletion(requested, results, [])).toMatchObject({
      requested: 10,
      succeeded: 5,
      generated: 5,
      manual: 0,
      completed: 5,
      failed: 0,
      pending: 5,
      complete: false,
      pendingNumbers: [1, 2, 5, 6, 10]
    });
  });

  it("is complete after all requested identities have generated content", () => {
    const results = requested.map(({ number }) => ({ practicalNumber: number }));

    expect(summarizeBulkCompletion(requested, results, [])).toEqual({
      requested: 10,
      succeeded: 10,
      generated: 10,
      manual: 0,
      completed: 10,
      failed: 0,
      pending: 0,
      complete: true,
      failedNumbers: [],
      pendingNumbers: []
    });
  });

  it("counts manual completion without changing requested identity", () => {
    const results = requested.slice(0, 8).map(({ number }) => ({ practicalNumber: number }));
    const manual = [{ practicalNumber: 9 }, { practicalNumber: 10 }];

    expect(summarizeBulkCompletion(requested, results, [], manual)).toMatchObject({
      requested: 10,
      generated: 8,
      manual: 2,
      completed: 10,
      complete: true,
      failedNumbers: [],
      pendingNumbers: []
    });
  });
});
