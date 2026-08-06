import { describe, expect, it } from "vitest";
import { jsPDF } from "jspdf";

/**
 * Evidence, taken from the emitted PDF bytes rather than from the source, that
 * code is drawn in the bold Courier face.
 *
 * The naive check — "does the string Courier-Bold appear in the file" — is
 * useless here and was wrong on the first attempt: jsPDF registers ALL
 * fourteen base-14 fonts in every document whether or not they are used, so
 * the name is present even in a document drawn entirely in normal weight.
 *
 * What actually proves selection is the content stream's `/F<n> <size> Tf`
 * operator. So this resolves /F<n> through the page's font resource
 * dictionary to the object that declares its /BaseFont, and asserts on that.
 */

function bytes(doc: jsPDF): string {
  // Latin1 keeps the raw bytes addressable as characters, which is what the
  // PDF's structural tokens are written in.
  return Buffer.from(doc.output("arraybuffer") as ArrayBuffer).toString("latin1");
}

/** The /BaseFont names actually selected by Tf operators in the content. */
function selectedFonts(doc: jsPDF): string[] {
  const pdf = bytes(doc);

  // /F5 12 0 R  ->  { F5: "12" }
  const resourceToObj = new Map<string, string>();
  for (const m of pdf.matchAll(/\/(F\d+)\s+(\d+)\s+0\s+R/g)) resourceToObj.set(m[1], m[2]);

  // 12 0 obj <</Type/Font/BaseFont/Courier-Bold ...  ->  { "12": "Courier-Bold" }
  const objToBaseFont = new Map<string, string>();
  for (const m of pdf.matchAll(/(\d+)\s+0\s+obj\s*<<([^>]*?)\/BaseFont\s*\/([A-Za-z-]+)/g)) {
    objToBaseFont.set(m[1], m[3]);
  }

  const out: string[] = [];
  for (const m of pdf.matchAll(/\/(F\d+)\s+[\d.]+\s+Tf/g)) {
    const obj = resourceToObj.get(m[1]);
    const base = obj ? objToBaseFont.get(obj) : undefined;
    if (base) out.push(base);
  }
  return out;
}

function drawCode(style: string): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  doc.setFont("courier", style);
  doc.setFontSize(9);
  doc.text("def insert(root, key):", 40, 40);
  return doc;
}

describe("exported PDF selects a bold monospace face for code", () => {
  it("selects Courier-Bold, where the previous weight selected Courier", () => {
    expect(selectedFonts(drawCode("bold"))).toContain("Courier-Bold");

    const before = selectedFonts(drawCode("normal"));
    expect(before).toContain("Courier");
    expect(before).not.toContain("Courier-Bold");
  });

  it("costs nothing in file size — both weights are base-14, neither embeds", () => {
    const build = (style: string) => {
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      doc.setFont("courier", style);
      doc.setFontSize(9);
      for (let i = 0; i < 60; i++) doc.text(`line ${i} of source code here`, 40, 40 + i * 11);
      return (doc.output("arraybuffer") as ArrayBuffer).byteLength;
    };

    // A base-14 swap moves only which resource the Tf operator names, so any
    // difference is a handful of bytes — not the ~150-250kB an embedded font
    // would have added to every exported manual.
    expect(Math.abs(build("bold") - build("normal"))).toBeLessThan(200);
  });
});
