import { describe, expect, it } from "vitest";
import { jsPDF } from "jspdf";

/**
 * The exported PDF draws code in a heavier weight than it used to. The whole
 * reason that was safe to do with a built-in rather than an embedded font is
 * that Courier and Courier-Bold are metric-compatible: both are PDF base-14
 * fonts with a 600/1000 em advance for every glyph.
 *
 * That is the load-bearing assumption behind "alignment cannot break" and
 * behind reusing monoCharWidth() for wrap arithmetic, so it is asserted here
 * rather than taken on faith. If a future jsPDF ever changed its base-14
 * metrics, this fails loudly instead of silently reflowing every code block in
 * every exported manual.
 */

const MONO = "courier";

function widthOf(doc: jsPDF, text: string, style: string, size: number): number {
  doc.setFont(MONO, style);
  doc.setFontSize(size);
  return (doc.getStringUnitWidth(text) * size) / doc.internal.scaleFactor;
}

describe("PDF code font: bold is metric-compatible with normal", () => {
  it("gives an identical advance width for a single glyph", () => {
    const doc = new jsPDF();
    expect(widthOf(doc, "M", "bold", 9)).toBeCloseTo(widthOf(doc, "M", "normal", 9), 10);
  });

  it("is monospaced — every glyph the same width, in both weights", () => {
    const doc = new jsPDF();
    const glyphs = ["M", "i", "l", "W", "1", ".", " ", "_", "#"];
    for (const style of ["normal", "bold"]) {
      const widths = glyphs.map((g) => widthOf(doc, g, style, 9));
      for (const w of widths) expect(w).toBeCloseTo(widths[0], 10);
    }
  });

  it("wraps a line to the same character count in either weight", () => {
    // This is the property that actually matters: wrapCodeLines derives
    // maxChars from monoCharWidth, so if the two weights disagreed, switching
    // to bold would silently re-wrap every code block.
    const doc = new jsPDF();
    const maxW = 400;
    const charsFor = (style: string) =>
      Math.floor(maxW / widthOf(doc, "M", style, 9));
    expect(charsFor("bold")).toBe(charsFor("normal"));
  });

  it("keeps a full line of source identical in width across weights", () => {
    const doc = new jsPDF();
    const line = "    def insert(root, key):  # returns the new subtree root";
    expect(widthOf(doc, line, "bold", 9)).toBeCloseTo(widthOf(doc, line, "normal", 9), 10);
  });
});
