import { describe, expect, it } from "vitest";
import { savedProgrammingResult, savedGeneralResult } from "@/lib/practicals/saved-result";
import { findPlaceholder } from "@/lib/ai/validation/checks";

describe("saved result rendering", () => {
  it("retains structured content, silent commands and truthful verification", () => {
    const result = savedProgrammingResult({
      aim: "Create a directory", steps: [{ command: "mkdir notes", observation: "" }],
      assumptions: ["Local directory", 7],
      testCases: [null, { scenario: "Normal", input: "notes", expected: "directory", count: "1" }],
      complexityAnalysis: [{ algorithm: "Creation", time: "O(1)", auxiliarySpace: "O(1)", outputSpace: "O(1)" }],
      codeBlocks: [{ technology: "Bash", code: "mkdir notes" }],
      outputVerification: { status: "unverified", engine: "model" }
    });
    expect(result.steps?.[0].observation).toBe("");
    expect(result.assumptions).toEqual(["Local directory"]);
    expect(result.testCases?.[0].count).toBe("1");
    expect(result.complexityAnalysis).toHaveLength(1);
    expect(result.codeBlocks?.[0].technology).toBe("Bash");
    expect(result.outputVerification).toEqual({ status: "unverified", engine: "model" });
  });

  it("drops malformed fields and unsafe figures without losing valid content", () => {
    const result = savedProgrammingResult({ aim: "Safe aim", code: { invalid: true },
      steps: [{ command: "", observation: "x" }, { command: "ls", observation: 4 }],
      figures: [{ section: "theory", caption: "Bad SVG", spec: { tool: "diagram", svg: '<svg><script>alert(1)</script></svg>' } }],
      outputVerification: { status: "pretend", engine: "external" }
    });
    expect(result.aim).toBe("Safe aim");
    expect(result.code).toBeUndefined();
    expect(result.steps).toEqual([]);
    expect(result.figures?.every((figure) => figure.spec.tool !== "diagram" || !figure.spec.svg.includes("<script"))).toBe(true);
    expect(result.outputVerification).toBeUndefined();
    expect(savedGeneralResult({ sections: [null, { title: "Aim", content: "Useful content" }, { title: 5, content: "invalid" }] }).sections).toEqual([{ title: "Aim", content: "Useful content" }]);
  });
});

describe("placeholder detection", () => {
  it("accepts educational prose about placeholders", () => {
    expect(findPlaceholder("Replace the hostname placeholder with the local lab hostname before running this command.")).toBeNull();
  });
  it.each(["Placeholder", "[placeholder]", "// TODO: implement", "...", "Your code here"])("still rejects the actual stub %s", (stub) => {
    expect(findPlaceholder(stub)).not.toBeNull();
  });
});
