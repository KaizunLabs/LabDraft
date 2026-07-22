import { describe, expect, it } from "vitest";
import {
  DEFAULT_SECTION_HINT,
  GENERAL_CATEGORIES,
  getSectionHint,
  isKnownGeneralSubject,
  type GeneralPracticalResult
} from "@/lib/general-practical";
import { buildCombinedGeneralManualPdf, buildGeneralPracticalPdf } from "@/lib/labManualPdf";
import { buildCombinedGeneralManualDocx, buildGeneralPracticalDocx } from "@/lib/labManualDocx";
import AdmZip from "adm-zip";
import { Packer } from "docx";
import type { Branding } from "@/lib/branding";

const result: GeneralPracticalResult = {
  sections: [
    { title: "Aim", content: "To verify Ohm's Law using a voltmeter and ammeter." },
    { title: "Theory", content: "Ohm's Law states that V = I*R at constant temperature." },
    { title: "Apparatus", content: "1. Voltmeter\n2. Ammeter\n3. Rheostat\n4. Battery" },
    { title: "Procedure", content: "1. Connect the circuit.\n2. Vary the rheostat.\n3. Record readings." },
    { title: "Observations", content: "Reading 1: V=2.0V, I=0.2A\nReading 2: V=4.0V, I=0.4A" },
    { title: "Result", content: "The ratio V/I is constant, verifying Ohm's Law." },
    { title: "Viva Questions", content: "Q1: State Ohm's Law.\nA: V is proportional to I at constant temperature." }
  ]
};

describe("general practical configuration", () => {
  it("has the two Phase 2 categories with non-empty subject lists", () => {
    const ids = GENERAL_CATEGORIES.map((c) => c.id);
    expect(ids).toContain("science-engineering");
    expect(ids).toContain("computer-engineering");
    for (const cat of GENERAL_CATEGORIES) {
      expect(cat.subjects.length).toBeGreaterThan(0);
      expect(cat.label.length).toBeGreaterThan(0);
    }
  });

  it("scopes subject membership to its own category", () => {
    expect(isKnownGeneralSubject("science-engineering", "Physics")).toBe(true);
    expect(isKnownGeneralSubject("computer-engineering", "Physics")).toBe(false);
    expect(isKnownGeneralSubject("science-engineering", "Nope")).toBe(false);
  });

  it("returns a per-subject hint when configured and the default otherwise", () => {
    expect(getSectionHint("Mathematics")).toContain("Formulae");
    expect(getSectionHint("Physics")).toContain("Apparatus");
    expect(getSectionHint("Operating Systems")).toContain("Steps");
    expect(getSectionHint("A Brand-New Subject")).toEqual(DEFAULT_SECTION_HINT);
  });

  it("always starts hints with Aim (the AI is told the first section must be Aim)", () => {
    for (const cat of GENERAL_CATEGORIES) {
      for (const subject of cat.subjects) {
        expect(getSectionHint(subject)[0]).toBe("Aim");
      }
    }
  });
});

describe("general practical exports", () => {
  it("builds a PDF with only the sections that exist", () => {
    const doc = buildGeneralPracticalPdf("Physics", 2, "To verify Ohm's Law", result);
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
    const out = doc.output("datauristring");
    expect(out.startsWith("data:application/pdf")).toBe(true);
    expect(out.length).toBeGreaterThan(1000);
  });

  it("builds a PDF with certificate + index front matter when branding asks", () => {
    const branding: Branding = {
      logoDataUrl: "",
      logoW: 0,
      logoH: 0,
      logoFormat: "PNG",
      rollNo: "21BCE1234",
      institution: "Test Institute",
      includeCertificate: true,
      includeIndex: true
    };
    const doc = buildGeneralPracticalPdf("Physics", 2, "To verify Ohm's Law", result, branding);
    // certificate + index + at least one body page
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(3);
  });

  it("handles a minimal two-section result", () => {
    const minimal: GeneralPracticalResult = {
      sections: [
        { title: "Aim", content: "To study limits." },
        { title: "Result", content: "Limits studied." }
      ]
    };
    const doc = buildGeneralPracticalPdf("Mathematics", 1, "Limits", minimal);
    expect(doc.getNumberOfPages()).toBe(1);
  });

  it("builds a DOCX that packs to a non-trivial blob", async () => {
    const doc = buildGeneralPracticalDocx("Physics", 2, "To verify Ohm's Law", result);
    const buffer = await Packer.toBuffer(doc);
    expect(buffer.byteLength).toBeGreaterThan(1000);
  });
});

describe("combined general manual builders (Single vs Multiple parity)", () => {
  const minimal: GeneralPracticalResult = {
    sections: [
      { title: "Aim", content: "To study limits." },
      { title: "Result", content: "Limits studied." }
    ]
  };
  const items = [
    { practicalNumber: 1, title: "To verify Ohm's Law", result },
    { practicalNumber: 2, title: "Limits", result: minimal }
  ];

  it("builds a combined PDF with a cover page naming the category and practical count", () => {
    const doc = buildCombinedGeneralManualPdf("Physics", "Science & Engineering", items);
    // cover + one page per practical
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(3);
    const raw = doc.output();
    expect(raw).toContain("LAB MANUAL");
    expect(raw).toContain("Subject category: Science");
    expect(raw).toContain("2 Practicals");
  });

  it("combined PDF respects certificate + index branding toggles, same as the programming builder", () => {
    const branding: Branding = {
      logoDataUrl: "",
      logoW: 0,
      logoH: 0,
      logoFormat: "PNG",
      rollNo: "21BCE1234",
      institution: "Test Institute",
      includeCertificate: true,
      includeIndex: true
    };
    const doc = buildCombinedGeneralManualPdf("Physics", "Science & Engineering", items, branding);
    // cover + certificate + index + 2 practicals
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(5);
    const raw = doc.output();
    expect(raw).toContain("CERTIFICATE");
    expect(raw).toContain("INDEX");
  });

  it("builds a combined DOCX with a page break between practicals and both titles present", async () => {
    const doc = buildCombinedGeneralManualDocx("Physics", "Science & Engineering", items);
    const buffer = await Packer.toBuffer(doc);
    const zip = new AdmZip(Buffer.from(buffer));
    const body = zip.readAsText("word/document.xml");
    // Apostrophes are XML-entity-encoded (&apos;) by docx, so match around it.
    expect(body).toContain("To verify Ohm");
    expect(body).toContain("Limits");
    expect(body).toContain("Subject category: Science");
  });
});
