import { describe, expect, it } from "vitest";
import { jsPDF } from "jspdf";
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

const result: PracticalResult = {
  aim: "Print Hello World.",
  code: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello World");\n    }\n}',
  // Deliberately distinct from anything inside `code` — a shared substring
  // ("Hello World" appears in both) would make an indexOf-based ordering
  // check find the wrong occurrence.
  expectedOutput: "PROGRAM_OUTPUT_SENTINEL"
};

const EXEC_PATH = "C:UsersUserDocumentsJava Programs"; // no backslashes: keeps PDF-string escaping out of the assertion

describe("Show Execution Path — off by default / absent means nothing drawn", () => {
  it("buildSinglePracticalPdf draws nothing extra when executionPath is omitted", () => {
    const doc = buildSinglePracticalPdf("Data Structures", 1, result, "Java");
    expect(pageText(doc, 1)).not.toContain(EXEC_PATH);
  });

  it("buildSinglePracticalPdf draws nothing extra when executionPath is an empty/whitespace string", () => {
    const doc = buildSinglePracticalPdf("Data Structures", 1, result, "Java", undefined, "   ");
    expect(pageText(doc, 1)).not.toContain(EXEC_PATH);
  });

  it("buildCombinedLabManualPdf draws nothing extra when executionPath is omitted", () => {
    const doc = buildCombinedLabManualPdf("Data Structures", "Java", [{ practicalNumber: 1, result }]);
    const all = Array.from({ length: doc.getNumberOfPages() }, (_, i) => pageText(doc, i + 1)).join("\n");
    expect(all).not.toContain(EXEC_PATH);
  });
});

describe("Show Execution Path — enabled", () => {
  it("draws the path in a single-practical PDF", () => {
    const doc = buildSinglePracticalPdf("Data Structures", 1, result, "Java", undefined, EXEC_PATH);
    expect(pageText(doc, 1)).toContain(EXEC_PATH);
  });

  it("draws the path in every practical of a combined PDF", () => {
    const items = [
      { practicalNumber: 1, result },
      { practicalNumber: 2, result: { aim: "Second.", code: "int x = 1;", expectedOutput: "1" } }
    ];
    const doc = buildCombinedLabManualPdf("Data Structures", "Java", items, undefined, EXEC_PATH);
    const all = Array.from({ length: doc.getNumberOfPages() }, (_, i) => pageText(doc, i + 1)).join("\n");
    const occurrences = all.split(EXEC_PATH).length - 1;
    // Two prompts per practical now carry the path — the one running the
    // command and the trailing idle prompt — so two practicals give four.
    expect(occurrences).toBe(4);
  });

  it("is never drawn when there is no Output section", () => {
    const noOutput: PracticalResult = { aim: "No output field.", code: "int x = 1;" };
    const doc = buildSinglePracticalPdf("Data Structures", 1, noOutput, "Java", undefined, EXEC_PATH);
    // No expectedOutput -> nothing for the path to precede -> nothing drawn.
    expect(pageText(doc, 1)).not.toContain(EXEC_PATH);
  });

  it("appears before the program output text in draw order", () => {
    const doc = buildSinglePracticalPdf("Data Structures", 1, result, "Java", undefined, EXEC_PATH);
    const text = pageText(doc, 1);
    expect(text.indexOf(EXEC_PATH)).toBeGreaterThan(-1);
    expect(text.indexOf("PROGRAM_OUTPUT_SENTINEL")).toBeGreaterThan(text.indexOf(EXEC_PATH));
  });

  it("does not throw and does not alter the generated code", () => {
    const doc = buildSinglePracticalPdf("Data Structures", 1, result, "Java", undefined, EXEC_PATH);
    const text = pageText(doc, 1);
    // The code block itself is untouched — same class/method text present.
    expect(text).toContain("public class Main");
    expect(text).toContain('System.out.println');
  });

  it("a long custom path still fits without throwing", () => {
    const longPath = "C:UsersA Very Long User NameDocumentsProjectsJavaExercisesSemester2LabWork".repeat(2);
    expect(() =>
      buildSinglePracticalPdf("Data Structures", 1, result, "Java", undefined, longPath)
    ).not.toThrow();
  });
});

describe("Custom execution path is embedded in the prompt, not a separate block", () => {
  it("replaces the default desktop path in the PS prompt", () => {
    const doc = buildSinglePracticalPdf("Data Structures", 1, result, "Java", undefined, EXEC_PATH);
    const text = pageText(doc, 1);
    expect(text).toContain(`PS ${EXEC_PATH}>`);
    // The hardcoded default must be gone entirely once a custom path is set.
    expect(text).not.toContain("Student");
  });

  it("keeps the default path when no custom path is given", () => {
    const doc = buildSinglePracticalPdf("Data Structures", 1, result, "Java");
    expect(pageText(doc, 1)).toContain("Student");
  });

  it("puts the run command on the same line as the prompt", () => {
    const doc = buildSinglePracticalPdf("Data Structures", 1, result, "Java", undefined, EXEC_PATH);
    const text = pageText(doc, 1);
    // `javac practical1.java; java practical1` is the Java run command.
    expect(text).toContain(`PS ${EXEC_PATH}> javac`);
  });

  it("applies to every supported language", () => {
    for (const [language, expected] of [
      ["Python", "python practical1.py"],
      ["Java", "javac practical1.java"],
      ["SQL", "sqlite3 lab.db"],
      ["HTML/CSS", "start practical1.html"]
    ] as const) {
      const doc = buildSinglePracticalPdf("Subject", 1, result, language, undefined, EXEC_PATH);
      const text = pageText(doc, 1);
      expect(text, language).toContain(`PS ${EXEC_PATH}>`);
      expect(text, language).toContain(expected);
    }
  });

  it("normalizes a trailing separator so the prompt has exactly one", () => {
    const doc = buildSinglePracticalPdf("Subject", 1, result, "Python", undefined, `${EXEC_PATH}/`);
    expect(pageText(doc, 1)).toContain(`PS ${EXEC_PATH}>`);
  });
});
