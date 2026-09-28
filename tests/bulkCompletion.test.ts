import { describe, expect, it } from "vitest";

import { bulkPanelHeading, summarizeBulkCompletion } from "@/lib/practicals/bulk-completion";
import { buildBulkManifest, failedBulkManifestItems, safeBulkFailureReason } from "@/lib/practicals/bulk-manifest";

const requested = Array.from({ length: 10 }, (_, index) => ({ number: index + 1 }));
const manifest = (generated: number[], failed: number[], manual: number[] = []) =>
  buildBulkManifest({
    requested: requested.map(({ number }) => ({ number, title: `Practical ${number}` })),
    generated: generated.map((practicalNumber) => ({ practicalNumber, result: { aim: "Generated" } })),
    failed: failed.map((number) => ({ number, error: "Provider unavailable" })),
    manual: manual.map((practicalNumber) => ({ practicalNumber, result: { aim: "Manual" } })),
    reservation: { sections: ["aim"] },
    estimateReservedPages: () => 1
  });

describe("bulk completion invariant", () => {
  it("keeps the actionable server-side aim-length error", () => {
    expect(safeBulkFailureReason(new Error("Aim is too long (max 2000 characters)."))).toBe("Aim is too long (max 2000 characters).");
  });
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
    expect(manifest([], []).every((item) => item.status === "pending")).toBe(true);
    expect(failedBulkManifestItems(manifest([], []))).toEqual([]);
  });

  it("keeps generated and remaining pending slots separate during progress", () => {
    const state = summarizeBulkCompletion(requested, [1, 2, 3].map((practicalNumber) => ({ practicalNumber })), []);
    expect(state).toMatchObject({ generated: 3, failed: 0, pending: 7 });
    expect(bulkPanelHeading(state, true)).toBe("Generating your lab manual");
    expect(failedBulkManifestItems(manifest([1, 2, 3], []))).toEqual([]);
  });

  it("shows recovery only for truly failed slots after settling", () => {
    const generated = [1, 3, 4, 6, 7, 8, 9, 10];
    const state = summarizeBulkCompletion(requested, generated.map((practicalNumber) => ({ practicalNumber })), [2, 5].map((number) => ({ number })));
    expect(state).toMatchObject({ generated: 8, failed: 2, pending: 0, complete: false });
    expect(bulkPanelHeading(state, false)).toBe("Partial manual ready to export");
    expect(failedBulkManifestItems(manifest(generated, [2, 5])).map((item) => item.practicalNumber)).toEqual([2, 5]);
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
    const retrying = manifest([3, 4, 7, 8, 9], []);
    expect(retrying[0]).toMatchObject({ practicalNumber: 1, originalTitleOrAim: "Practical 1", status: "pending" });
    expect(failedBulkManifestItems(retrying)).toEqual([]);
    expect(manifest([1, 3, 4, 7, 8, 9], [2, 5, 6, 10])[0].status).toBe("generated");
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
    expect(manifest([1, 2, 3, 4, 5, 6, 7, 8], [9, 10], [9, 10])[8]).toMatchObject({
      practicalNumber: 9, originalTitleOrAim: "Practical 9", status: "manual"
    });
  });

  it("keeps cancelled unstarted slots pending rather than calling them failed", () => {
    const state = summarizeBulkCompletion(requested, [{ practicalNumber: 1 }], []);
    expect(state).toMatchObject({ generated: 1, failed: 0, pending: 9 });
    expect(failedBulkManifestItems(manifest([1], []))).toEqual([]);
  });
});
