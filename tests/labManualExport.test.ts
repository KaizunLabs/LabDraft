import { describe, it, expect } from "vitest";
import AdmZip from "adm-zip";
import { Packer } from "docx";
import { buildSinglePracticalPdf, buildCombinedLabManualPdf } from "@/lib/labManualPdf";
import { buildSinglePracticalDocx, buildCombinedLabManualDocx } from "@/lib/labManualDocx";
import type { Branding } from "@/lib/branding";
import type { PracticalResult } from "@/lib/ai-types";

// 1x1 red PNG
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const branding: Branding = {
  logoDataUrl: PNG,
  logoW: 1,
  logoH: 1,
  logoFormat: "PNG",
  rollNo: "21BCE1234",
  institution: "",
  includeCertificate: false,
  includeIndex: false
};

// Only aim + code selected — theory/algorithm/output/conclusion omitted.
const partial: PracticalResult = {
  aim: "To implement a stack using arrays.",
  code: "class Stack:\n    pass"
};

describe("export pipeline with branding + partial sections", () => {
  it("builds a single PDF with a logo and roll no, omitting unselected sections", () => {
    const doc = buildSinglePracticalPdf("Data Structures", 1, partial, "Python", branding);
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
    const out = doc.output("datauristring");
    expect(out.startsWith("data:application/pdf")).toBe(true);
    expect(out.length).toBeGreaterThan(1000);
  });

  it("builds a combined PDF with branding", () => {
    const doc = buildCombinedLabManualPdf(
      "Data Structures",
      "Python",
      [
        { practicalNumber: 1, result: partial },
        { practicalNumber: 2, result: { aim: "Queues.", theory: "Theory text." } }
      ],
      branding
    );
    // cover + at least one page per practical
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(3);
  });

  it("builds a PDF with no branding at all (logo/roll no optional)", () => {
    const doc = buildSinglePracticalPdf("Data Structures", 1, partial, "Python");
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
  });

  it("DOCX embeds the logo in a header, roll no in a footer, and says 'Practical - 1'", async () => {
    const doc = buildSinglePracticalDocx("Data Structures", 1, partial, "Python", branding);
    const buf = await Packer.toBuffer(doc);
    const zip = new AdmZip(Buffer.from(buf));
    const names = zip.getEntries().map((e) => e.entryName);

    expect(names.some((n) => /word\/header\d*\.xml/.test(n))).toBe(true);
    expect(names.some((n) => /word\/footer\d*\.xml/.test(n))).toBe(true);
    expect(names.some((n) => n.startsWith("word/media/"))).toBe(true);

    const body = zip.readAsText("word/document.xml");
    expect(body).toContain("Practical - 1");
    expect(body).not.toContain("SET:");
    // unselected sections must not render headers
    expect(body).toContain("Aim");
    expect(body).not.toContain("Conclusion");

    const footer = zip.readAsText(names.find((n) => /word\/footer\d*\.xml/.test(n))!);
    expect(footer).toContain("21BCE1234");

    // Header logo should render at a visibly larger size than the old 40px
    // default (docx uses 9525 EMU/px, so 60px height -> cy="571500").
    const header = zip.readAsText(names.find((n) => /word\/header\d*\.xml/.test(n))!);
    expect(header).toContain('cy="571500"');
  });

  it("PDF adds certificate + index front matter when toggled on", () => {
    const doc = buildCombinedLabManualPdf(
      "Data Structures",
      "Python",
      [
        { practicalNumber: 1, result: partial },
        { practicalNumber: 2, result: { aim: "Queues.", theory: "Theory text." } }
      ],
      { ...branding, institution: "Parul University", includeCertificate: true, includeIndex: true }
    );
    // cover + certificate + index + one page per practical
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(5);
    const raw = doc.output();
    expect(raw).toContain("CERTIFICATE");
    expect(raw).toContain("INDEX");
    expect(raw).toContain("Parul University");
    expect(raw).toContain("Head of Department");
  });

  it("PDF front matter stays off by default (page count unchanged)", () => {
    const withDefaults = buildSinglePracticalPdf("Data Structures", 1, partial, "Python", branding);
    expect(withDefaults.getNumberOfPages()).toBe(1);
    const raw = withDefaults.output();
    expect(raw).not.toContain("CERTIFICATE");
  });

  it("single-practical PDF supports certificate + index too", () => {
    const doc = buildSinglePracticalPdf("Data Structures", 3, partial, "Python", {
      ...branding,
      includeCertificate: true,
      includeIndex: true
    });
    expect(doc.getNumberOfPages()).toBe(3); // certificate, index, body
    const raw = doc.output();
    expect(raw).toContain("CERTIFICATE");
    expect(raw).toContain("INDEX");
  });

  it("DOCX with a blank roll no prints no roll text", async () => {
    const doc = buildCombinedLabManualDocx(
      "Data Structures",
      "Python",
      [{ practicalNumber: 1, result: partial }],
      { ...branding, rollNo: "" }
    );
    const buf = await Packer.toBuffer(doc);
    const zip = new AdmZip(Buffer.from(buf));
    const names = zip.getEntries().map((e) => e.entryName);
    const footer = zip.readAsText(names.find((n) => /word\/footer\d*\.xml/.test(n))!);
    expect(footer).not.toContain("21BCE1234");
    expect(footer).not.toContain("undefined");
  });
});
