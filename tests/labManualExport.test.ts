import { describe, it, expect } from "vitest";
import AdmZip from "adm-zip";
import { Packer } from "docx";
import {
  buildSinglePracticalPdf,
  buildCombinedLabManualPdf,
  buildCombinedLabManualPdfResponsive
} from "@/lib/labManualPdf";
import { buildSinglePracticalDocx, buildCombinedLabManualDocx } from "@/lib/labManualDocx";
import type { Branding } from "@/lib/branding";
import type { PracticalResult, TerminalStep } from "@/lib/ai-types";
import type { ScreenshotMap } from "@/lib/labManualPdf";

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
  studentName: "",
  department: "",
  academicYear: "",
  submissionDate: "",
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

  it("yields between practicals while preserving combined PDF ordering", async () => {
    const yields: number[] = [];
    const items = Array.from({ length: 10 }, (_, index) => ({
      practicalNumber: index + 1,
      result: { title: `Item ${index + 1}`, aim: `Aim ${index + 1}` }
    }));
    const doc = await buildCombinedLabManualPdfResponsive(
      "Algorithms",
      "Python",
      items,
      undefined,
      undefined,
      "ide",
      undefined,
      "mac",
      async () => {
        yields.push(yields.length + 1);
      }
    );

    // Canonical pagination is two-pass: one cooperative yield after measuring
    // each slot, then one after rendering it.
    expect(yields).toHaveLength(20);
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(11);
    const raw = doc.output();
    expect(raw.indexOf("Item 1")).toBeLessThan(raw.indexOf("Item 10"));
  });

  it("keeps the problem heading and concise Aim distinct without duplicating legacy aims", () => {
    const doc = buildSinglePracticalPdf(
      "Algorithms",
      2,
      {
        problemStatement: "Given a string, find the longest substring without repeated characters.",
        aim: "To implement a sliding-window solution for unique substrings."
      },
      "Java"
    );
    const raw = doc.output();
    expect(raw).toContain("Given a string, find the longest substring without repeated characters.");
    expect(raw).toContain("Aim");
    expect(raw).toContain("To implement a sliding-window solution for unique substrings.");

    const legacy = buildSinglePracticalPdf("Algorithms", 2, { aim: "Legacy heading only." }, "Java").output();
    expect(legacy.match(/\(Aim\) Tj/g) ?? []).toHaveLength(0);
  });

  it("normalizes unsupported PDF prose punctuation to stable ASCII", () => {
    const raw = buildSinglePracticalPdf(
      "Algorithms",
      1,
      { aim: "Glyph check", theory: "Input → Output — verified…" },
      "Python"
    ).output();
    expect(raw).toContain("Input -> Output - verified...");
    expect(raw).not.toContain("→");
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
    // The legacy aim is already the heading, so it is not duplicated as an
    // identical Aim section.
    expect(body).toContain("To implement a stack using arrays.");
    expect(body).not.toContain(">Aim<");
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

  it("exports analysis, edge-case counts, and honest output labels to PDF and DOCX", async () => {
    const analyzed: PracticalResult = {
      title: "Backtracking subsets",
      problemStatement: "Generate distinct subsets from repeated values.",
      aim: "To implement and test duplicate-safe backtracking.",
      assumptions: ["Duplicate input values are allowed."],
      complexityAnalysis: [
        { algorithm: "Subsets", time: "O(n * 2^n)", auxiliarySpace: "O(n)", outputSpace: "O(n * 2^n)" }
      ],
      testCases: [
        { scenario: "Duplicate input", input: "[1, 1, 2]", expected: "Distinct subsets", count: "6" }
      ],
      code: "System.out.println(6);",
      expectedOutput: "6",
      outputVerification: { status: "unverified", engine: "model", note: "Not run." }
    };
    const pdf = buildSinglePracticalPdf("Algorithms", 1, analyzed, "Java").output();
    expect(pdf).toContain("Backtracking subsets");
    expect(pdf).toContain("Complexity Analysis");
    expect(pdf).toContain("Duplicate input");
    expect(pdf).toContain("Expected Output \\(not runtime verified\\)");
    expect(pdf).toContain("Not run.");

    const docx = await Packer.toBuffer(buildSinglePracticalDocx("Algorithms", 1, analyzed, "Java"));
    const xml = new AdmZip(Buffer.from(docx)).readAsText("word/document.xml");
    expect(xml).toContain("Complexity Analysis");
    expect(xml).toContain("Duplicate input");
    expect(xml).toContain("Expected Output (not runtime verified)");
    expect(xml).toContain("Not run.");
  });

  it("keeps an executed program's empty stdout visible as a verified no-output result", () => {
    const doc = buildSinglePracticalPdf(
      "Algorithms",
      1,
      {
        code: "public class Main {}",
        expectedOutput: "",
        outputVerification: { status: "verified", engine: "sandbox", note: "Executed." }
      },
      "Java"
    );
    const raw = doc.output();
    expect(raw).toContain("Verified Output");
    expect(raw).toContain("\\(no console output\\)");
  });

  it("Index page has 5 columns (Sr. No. / Title / Page No. / Date / Remarks) and a double-border frame", () => {
    const doc = buildCombinedLabManualPdf(
      "Data Structures",
      "Python",
      [
        { practicalNumber: 1, result: partial },
        { practicalNumber: 2, result: { aim: "Implement a queue using linked lists.", theory: "Theory text." } }
      ],
      { ...branding, includeIndex: true }
    );
    const raw = doc.output();
    expect(raw).toContain("Sr. No.");
    expect(raw).toContain("Practical Title / Aim");
    expect(raw).toContain("Page No.");
    expect(raw).toContain("Date");
    expect(raw).toContain("Remarks / Marks");
  });

  it("Index table's double-border frame doesn't throw on a 12-practical bulk export", () => {
    const items = Array.from({ length: 12 }, (_, i) => ({
      practicalNumber: i + 1,
      result: { aim: `Practical ${i + 1}: a short aim.`, code: "print(1)" }
    }));
    expect(() =>
      buildCombinedLabManualPdf("Data Structures", "Python", items, { ...branding, includeIndex: true })
    ).not.toThrow();
  });

  it("Index page's double-border frame doesn't throw for a single-practical export", () => {
    expect(() =>
      buildSinglePracticalPdf("Data Structures", 1, partial, "Python", { ...branding, includeIndex: true })
    ).not.toThrow();
  });

  it("a very long practical title wraps/truncates gracefully in the narrower Index title column", () => {
    const longAim =
      "Implement a resilient data pipeline that ingests, validates, transforms, and reconciles " +
      "heterogeneous sensor readings collected from multiple industrial IoT devices operating in " +
      "real time across geographically distributed manufacturing facilities.";
    const doc = buildCombinedLabManualPdf(
      "Data Structures",
      "Python",
      [
        { practicalNumber: 1, result: { aim: longAim, code: "print(1)" } },
        { practicalNumber: 2, result: { aim: "Short aim.", code: "print(2)" } }
      ],
      { ...branding, includeIndex: true }
    );
    // Must not throw during layout, and the first wrapped fragment of the
    // long title (before it wraps or gets truncated) should still appear.
    const raw = doc.output();
    expect(raw).toContain("Implement a resilient data pipeline");
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(4); // cover + index + 2 practicals
  });

  const kaliSteps: TerminalStep[] = [
    {
      command: "nmap -sV 192.168.1.5",
      observation: "PORT   STATE SERVICE\n22/tcp open  ssh",
      screenshotHint: "nmap scan summary"
    },
    { command: "cat scan.log", observation: "scan completed in 4.21s", screenshotHint: null }
  ];
  const kaliResult: PracticalResult = {
    aim: "To scan a target host for open ports using nmap.",
    steps: kaliSteps
  };

  it("renders a kali/linux practical's steps without an unfinished screenshot placeholder", () => {
    const doc = buildSinglePracticalPdf("Cyber Security", 1, kaliResult, "Other", undefined, undefined, "kali");
    const raw = doc.output();
    expect(raw).toContain("nmap -sV 192.168.1.5");
    expect(raw).not.toContain("Insert screenshot: nmap scan summary");
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
  });

  it("embeds an attached screenshot image instead of the placeholder when one is provided", () => {
    const screenshots: ScreenshotMap = {
      "1:0": { dataUrl: PNG, width: 1, height: 1, format: "PNG" }
    };
    expect(() =>
      buildSinglePracticalPdf("Cyber Security", 1, kaliResult, "Other", undefined, undefined, "kali", screenshots)
    ).not.toThrow();
    const doc = buildSinglePracticalPdf(
      "Cyber Security",
      1,
      kaliResult,
      "Other",
      undefined,
      undefined,
      "kali",
      screenshots
    );
    const raw = doc.output();
    // Step 0 has an attached image, so its placeholder text must NOT appear.
    expect(raw).not.toContain("Insert screenshot: nmap scan summary");
  });

  it("PDF draws a caption only when the screenshot is actually embedded", () => {
    const withImage = buildSinglePracticalPdf("Cyber Security", 1, kaliResult, "Other", undefined, undefined, "kali", {
      "1:0": { dataUrl: PNG, width: 1, height: 1, format: "PNG" }
    });
    const rawWith = withImage.output();
    expect(rawWith).toContain("Figure: nmap scan summary");

    const withoutImage = buildSinglePracticalPdf("Cyber Security", 1, kaliResult, "Other", undefined, undefined, "kali");
    const rawWithout = withoutImage.output();
    expect(rawWithout).not.toContain("Insert screenshot: nmap scan summary");
    expect(rawWithout).not.toContain("Figure: nmap scan summary");
  });

  it("omits a corrupt screenshot and its caption without adding an empty page", () => {
    const doc = buildSinglePracticalPdf(
      "Cyber Security",
      1,
      kaliResult,
      "Other",
      undefined,
      undefined,
      "kali",
      { "1:0": { dataUrl: "data:image/png;base64,not-valid", width: 800, height: 600, format: "PNG" } }
    );
    expect(doc.getNumberOfPages()).toBe(1);
    expect(doc.output()).not.toContain("Figure: nmap scan summary");
  });

  it("DOCX embeds the image + caption when present and omits the slot when absent", async () => {
    const withImage = buildSinglePracticalDocx("Cyber Security", 1, kaliResult, "Other", undefined, "kali", {
      "1:0": { dataUrl: PNG, width: 1, height: 1, format: "PNG" }
    });
    const zip = new AdmZip(Buffer.from(await Packer.toBuffer(withImage)));
    const names = zip.getEntries().map((e) => e.entryName);
    expect(names.some((n) => n.startsWith("word/media/"))).toBe(true);
    const body = zip.readAsText("word/document.xml");
    expect(body).toContain("Figure: nmap scan summary");
    expect(body).not.toContain("Insert screenshot: nmap scan summary");

    const withoutImage = buildSinglePracticalDocx("Cyber Security", 1, kaliResult, "Other", undefined, "kali");
    const body2 = new AdmZip(Buffer.from(await Packer.toBuffer(withoutImage))).readAsText("word/document.xml");
    expect(body2).not.toContain("Insert screenshot: nmap scan summary");
    expect(body2).not.toContain("Figure: nmap scan summary");
  });

  it("combined manual PDF threads environment + screenshots through to every practical", () => {
    const doc = buildCombinedLabManualPdf(
      "Cyber Security",
      "Other",
      [
        { practicalNumber: 1, result: kaliResult },
        { practicalNumber: 2, result: { aim: "Follow-up scan.", steps: kaliSteps } }
      ],
      undefined,
      undefined,
      "kali"
    );
    const raw = doc.output();
    expect(raw).toContain("nmap -sV 192.168.1.5");
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(3);
  });

  it("an ide-environment practical with no steps still renders the legacy expectedOutput terminal block (non-regression)", () => {
    const doc = buildSinglePracticalPdf("Data Structures", 1, {
      aim: "To implement a stack using arrays.",
      expectedOutput: "Pushed: 10\nPushed: 20\nPopped: 20"
    });
    const raw = doc.output();
    expect(raw).toContain("Pushed: 10");
  });

  it("DOCX renders a kali practical's steps as dark terminal paragraphs without placeholders", async () => {
    const doc = buildSinglePracticalDocx("Cyber Security", 1, kaliResult, "Other", undefined, "kali");
    const buf = await Packer.toBuffer(doc);
    const zip = new AdmZip(Buffer.from(buf));
    const body = zip.readAsText("word/document.xml");
    expect(body).toContain("nmap -sV 192.168.1.5");
    expect(body).not.toContain("Insert screenshot: nmap scan summary");
    expect(body).toContain("1A1A1A"); // dark terminal shading
  });

  it("DOCX embeds an attached screenshot image instead of the placeholder text", async () => {
    const screenshots: ScreenshotMap = {
      "1:0": { dataUrl: PNG, width: 1, height: 1, format: "PNG" }
    };
    const doc = buildSinglePracticalDocx("Cyber Security", 1, kaliResult, "Other", undefined, "kali", screenshots);
    const buf = await Packer.toBuffer(doc);
    const zip = new AdmZip(Buffer.from(buf));
    const names = zip.getEntries().map((e) => e.entryName);
    const body = zip.readAsText("word/document.xml");
    expect(body).not.toContain("Insert screenshot: nmap scan summary");
    expect(names.filter((n) => n.startsWith("word/media/")).length).toBeGreaterThanOrEqual(1);
  });

  it("DOCX IDE output includes the canonical command in a terminal transcript", async () => {
    const doc = buildSinglePracticalDocx("Data Structures", 1, {
      aim: "To implement a stack using arrays.",
      expectedOutput: "Pushed: 10\nPushed: 20\nPopped: 20"
    });
    const buf = await Packer.toBuffer(doc);
    const zip = new AdmZip(Buffer.from(buf));
    const body = zip.readAsText("word/document.xml");
    expect(body).toContain("Pushed: 10");
    expect(body).toContain("python practical1.py");
    expect(body).toContain("1A1A1A");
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
