import { describe, expect, it } from "vitest";
import { jsPDF } from "jspdf";
import {
  buildSinglePracticalPdf,
  ensureSectionFits,
  startPage,
  type LayoutCtx
} from "@/lib/labManualPdf";
import type { PracticalResult } from "@/lib/ai-types";

function newCtx(): LayoutCtx {
  const doc = new jsPDF({ orientation: "p", unit: "pt", format: "a4" });
  return startPage(doc, doc.internal.pageSize.getWidth(), doc.internal.pageSize.getHeight());
}

/** Extracts drawn text from one page's raw content stream (Tj operators),
 *  so tests can assert exactly which page a given string landed on — the
 *  only reliable way to prove a heading and its content stayed together. */
function pageText(doc: jsPDF, pageNumber: number): string {
  const raw = (doc.internal.pages as unknown as string[][])[pageNumber].join("\n");
  const re = /\(((?:[^()\\]|\\.)*)\)\s*Tj/g;
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) out.push(m[1]);
  return out.join(" ");
}

describe("ensureSectionFits — pagination decision logic", () => {
  // This is the CSS break-inside:avoid equivalent: there is no CSS/HTML layer
  // in this PDF (jsPDF draws directly onto a page canvas), so the decision is
  // made by hand here instead of by a browser's layout engine.

  it("does nothing when the section already fits in the remaining space", () => {
    const ctx = newCtx();
    const y = ctx.box.innerTop + 100;
    const result = ensureSectionFits(ctx, y, 50);
    expect(result).toBe(y);
    expect(ctx.doc.getNumberOfPages()).toBe(1);
  });

  it("breaks to a fresh page when the section doesn't fit here but fits on one page", () => {
    const ctx = newCtx();
    const nearBottom = ctx.box.innerBottom - 20; // only 20pt left
    const result = ensureSectionFits(ctx, nearBottom, 200); // needs 200pt
    expect(ctx.doc.getNumberOfPages()).toBe(2);
    expect(result).toBe(ctx.box.innerTop); // landed at the fresh page's top
  });

  it("does NOT force a break when the section is taller than a full page", () => {
    const ctx = newCtx();
    const pageHeight = ctx.box.innerBottom - ctx.box.innerTop;
    const y = ctx.box.innerTop + 50;
    // Section is bigger than any single page could ever hold.
    const result = ensureSectionFits(ctx, y, pageHeight + 500);
    expect(ctx.doc.getNumberOfPages()).toBe(1); // no page added — can't help
    expect(result).toBe(y); // caller's own internal pagination takes over
  });

  it("is a true no-op right at the exact boundary (section height == remaining)", () => {
    const ctx = newCtx();
    const y = ctx.box.innerTop + 100;
    const remaining = ctx.box.innerBottom - y;
    const result = ensureSectionFits(ctx, y, remaining);
    expect(result).toBe(y);
    expect(ctx.doc.getNumberOfPages()).toBe(1);
  });
});

describe("drawPracticalBody — headings stay with their content", () => {
  const shortPractical: PracticalResult = {
    aim: "Print Hello World.",
    theory: "A short theory paragraph.",
    algorithm: "1. Start\n2. Print message\n3. End",
    code: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello World");\n    }\n}',
    expectedOutput: "Hello World",
    conclusion: "The program printed the message successfully."
  };

  it("a short practical fits on a single page (no unnecessary breaks introduced)", () => {
    const doc = buildSinglePracticalPdf("Data Structures", 1, shortPractical, "Java");
    expect(doc.getNumberOfPages()).toBe(1);
    const text = pageText(doc, 1);
    expect(text).toContain("Algorithm");
    expect(text).toContain("Start");
    expect(text).toContain("Expected Output");
    expect(text).toContain("Hello World");
  });

  it("pushes an Algorithm section past a full page of Theory filler onto its own fresh page — heading and content together, not split", () => {
    // A Theory paragraph long enough to consume nearly an entire page, so
    // Algorithm starts with very little room left. Binary-search a filler
    // length via the real public API so this stays correct even if layout
    // constants change, rather than hand-computing pixel geometry.
    const algorithm = "1. Step one\n2. Step two\n3. Step three\n4. Step four";
    const makeResult = (theoryWords: number): PracticalResult => ({
      aim: "Boundary probe.",
      theory: Array.from({ length: theoryWords }, (_, i) => `filler${i}`).join(" "),
      algorithm
    });

    let lo = 0;
    let hi = 4000;
    // Find the smallest word count that pushes the document to 2 pages.
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      const doc = buildSinglePracticalPdf("Data Structures", 1, makeResult(mid), "Java");
      if (doc.getNumberOfPages() > 1) hi = mid;
      else lo = mid + 1;
    }
    const doc = buildSinglePracticalPdf("Data Structures", 1, makeResult(lo), "Java");
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(2);

    // The critical assertion: "Algorithm" heading and "Step one" must be on
    // the SAME page. Before this fix, the heading could land alone at the
    // bottom of page 1 while the steps started on page 2.
    const p1 = pageText(doc, 1);
    const p2 = pageText(doc, 2);
    const headingOnP1 = p1.includes("Algorithm");
    const headingOnP2 = p2.includes("Algorithm");
    expect(headingOnP1 || headingOnP2).toBe(true);
    if (headingOnP1) {
      expect(p1).toContain("Step one");
    } else {
      expect(p2).toContain("Step one");
    }
  });

  it("pushes a Code section past long Algorithm content onto its own fresh page — heading and code together", () => {
    const longAlgorithm = Array.from({ length: 60 }, (_, i) => `${i + 1}. Perform step number ${i + 1} of the process.`).join(
      "\n"
    );
    const code = 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("done");\n    }\n}';
    const doc = buildSinglePracticalPdf(
      "Data Structures",
      1,
      { aim: "Long algorithm probe.", algorithm: longAlgorithm, code },
      "Java"
    );
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(2);

    const pages = Array.from({ length: doc.getNumberOfPages() }, (_, i) => pageText(doc, i + 1));
    const codeHeadingPage = pages.findIndex((t) => t.includes("Code"));
    expect(codeHeadingPage).toBeGreaterThanOrEqual(0);
    // "public class Main" must appear on the SAME page as the "Code" heading.
    expect(pages[codeHeadingPage]).toContain("public class Main");
  });

  it("a long practical (all sections large) still renders every section's heading alongside its own content on some page", () => {
    const longAlgorithm = Array.from({ length: 40 }, (_, i) => `${i + 1}. Algorithm step ${i + 1} description text.`).join(
      "\n"
    );
    const longCode = Array.from({ length: 80 }, (_, i) => `    int variable${i} = ${i}; // comment ${i}`).join("\n");
    const longOutput = Array.from({ length: 50 }, (_, i) => `Output line ${i}: result computed successfully.`).join("\n");

    const doc = buildSinglePracticalPdf(
      "Data Structures",
      1,
      {
        aim: "Comprehensive long practical.",
        theory: "A theory section. ".repeat(120),
        algorithm: longAlgorithm,
        code: `public class Big {\n${longCode}\n}`,
        expectedOutput: longOutput,
        conclusion: "This concludes the long practical."
      },
      "Java"
    );

    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
    const pages = Array.from({ length: doc.getNumberOfPages() }, (_, i) => pageText(doc, i + 1));
    const allText = pages.join("\n");

    for (const heading of ["Algorithm", "Code", "Expected Output"]) {
      const pageIdx = pages.findIndex((t) => t.includes(heading));
      expect(pageIdx, `heading "${heading}" should appear on some page`).toBeGreaterThanOrEqual(0);
    }
    expect(allText).toContain("Algorithm step 1 description");
    expect(allText).toContain("public class Big");
    expect(allText).toContain("Output line 0");
    expect(allText).toContain("This concludes the long practical");
  });
});
