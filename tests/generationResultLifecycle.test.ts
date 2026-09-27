import { describe, expect, it, vi } from "vitest";
import {
  clearLegacyGeneratedResultDrafts,
  generationResultFingerprint,
  LEGACY_GENERATED_RESULT_KEYS
} from "@/lib/generation-result-context";

describe("generation result context", () => {
  it("is stable across object key order but preserves array order", () => {
    const first = generationResultFingerprint({ subject: "DAA", rows: [1, 2], nested: { b: 2, a: 1 } });
    const reordered = generationResultFingerprint({ nested: { a: 1, b: 2 }, rows: [1, 2], subject: "DAA" });
    const changedRows = generationResultFingerprint({ subject: "DAA", rows: [2, 1], nested: { a: 1, b: 2 } });

    expect(first).toBe(reordered);
    expect(first).not.toBe(changedRows);
  });

  it("changes when a generation-defining input changes", () => {
    const base = {
      method: "onebyone",
      subject: "Design and Analysis of Algorithms",
      language: "Java",
      environment: "ide",
      terminalOs: "mac",
      rows: [{ number: 1, aim: "Check an anagram" }]
    };

    expect(generationResultFingerprint(base)).not.toBe(
      generationResultFingerprint({ ...base, language: "Python" })
    );
    expect(generationResultFingerprint(base)).not.toBe(
      generationResultFingerprint({ ...base, rows: [{ number: 1, aim: "Word ladder" }] })
    );
  });

  it("removes both legacy completed-result drafts", () => {
    const removeItem = vi.fn();
    clearLegacyGeneratedResultDrafts({ removeItem });

    expect(removeItem.mock.calls.map(([key]) => key)).toEqual([...LEGACY_GENERATED_RESULT_KEYS]);
  });

  it("does not throw when browser storage is unavailable", () => {
    expect(() =>
      clearLegacyGeneratedResultDrafts({
        removeItem() {
          throw new Error("blocked");
        }
      })
    ).not.toThrow();
  });
});
