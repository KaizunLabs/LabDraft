import { describe, expect, it } from "vitest";
import type { jsPDF } from "jspdf";
import { buildCombinedLabManualPdf, buildSinglePracticalPdf } from "@/lib/labManualPdf";
import type { PracticalResult } from "@/lib/ai-types";

function pageText(doc: jsPDF, pageNumber: number): string {
  const raw = (doc.internal.pages as unknown as string[][])[pageNumber].join("\n");
  const re = /\(((?:[^()\\]|\\.)*)\)\s*Tj/g;
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) out.push(m[1]);
  return out.join(" ");
}

const simple: PracticalResult = { aim: "Print Hello World.", code: "int x = 1;" };

describe("'Made on' timestamp placement", () => {
  it("appears exactly once, on the last page, for a single-practical PDF", () => {
    const doc = buildSinglePracticalPdf("Data Structures", 1, simple, "Java");
    const n = doc.getNumberOfPages();
    for (let p = 1; p < n; p++) {
      expect(pageText(doc, p), `page ${p} should NOT have the timestamp`).not.toContain("Made on:");
    }
    expect(pageText(doc, n)).toContain("Made on:");
  });

  it("appears exactly once — on the last page — for a multi-practical combined PDF, not once per page", () => {
    const items = Array.from({ length: 5 }, (_, i) => ({
      practicalNumber: i + 1,
      result: { aim: `Practical ${i + 1}`, code: "int x = 1;", expectedOutput: "1" }
    }));
    const doc = buildCombinedLabManualPdf("Data Structures", "Java", items);
    const n = doc.getNumberOfPages();
    expect(n).toBeGreaterThan(1);

    let occurrences = 0;
    for (let p = 1; p <= n; p++) {
      if (pageText(doc, p).includes("Made on:")) occurrences++;
    }
    expect(occurrences).toBe(1);
    expect(pageText(doc, n)).toContain("Made on:");
  });

  it("coexists with the page number and roll no. footer without throwing", () => {
    expect(() =>
      buildSinglePracticalPdf("Data Structures", 1, simple, "Java", {
        logoDataUrl: null,
        logoW: 0,
        logoH: 0,
        logoFormat: "PNG",
        rollNo: "21BCE1234",
        institution: "",
        includeCertificate: false,
        includeIndex: false
      })
    ).not.toThrow();
  });
});
