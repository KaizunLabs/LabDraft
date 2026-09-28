import { describe, expect, it } from "vitest";
import {
  normalizeAlgorithmLines,
  normalizeFigureCaption,
  normalizePdfText,
  normalizeProblemStatement,
  practicalDisplayTitle
} from "@/lib/export-text";

describe("PDF prose normalization", () => {
  it("converts unsupported punctuation without touching ordinary text", () => {
    expect(normalizePdfText("Start → end — ‘safe’ … 3×4")).toBe("Start -> end - 'safe' ... 3x4");
  });
});

describe("algorithm line normalization", () => {
  it("keeps mixed numbered and lettered hierarchy without double numbering", () => {
    expect(normalizeAlgorithmLines("1. Choose a pivot\na. Scan left\nb. Scan right\n2) Partition")).toEqual([
      "1. Choose a pivot",
      "   a. Scan left",
      "   b. Scan right",
      "2. Partition"
    ]);
  });

  it("numbers plain algorithm lines exactly once", () => {
    expect(normalizeAlgorithmLines("Read input\nProcess value\nPrint result")).toEqual([
      "1. Read input",
      "2. Process value",
      "3. Print result"
    ]);
  });

  it("does not treat a decimal at the start of mathematical prose as a list marker", () => {
    expect(normalizeAlgorithmLines("1.5 * n operations\nReturn the result")).toEqual([
      "1. 1.5 * n operations",
      "2. Return the result"
    ]);
  });
});

describe("document prose normalization", () => {
  it("removes repeated renderer-owned figure prefixes", () => {
    expect(normalizeFigureCaption("Figure: Figure: Backtracking flowchart")).toBe("Backtracking flowchart");
  });

  it("repairs joined prose without altering ordinary words", () => {
    expect(normalizeProblemStatement("BacktrackingSubsets. PermutationsUse swaps.")).toBe(
      "Backtracking Subsets. Permutations Use swaps."
    );
  });

  it("prefers a concise title and derives a legacy fallback without ellipsis", () => {
    expect(practicalDisplayTitle("Recursive Backtracking Algorithms", "To implement three algorithms.")).toBe(
      "Recursive Backtracking Algorithms"
    );
    expect(practicalDisplayTitle(undefined, "To implement a stack.")).toBe("To implement a stack.");
  });
});
