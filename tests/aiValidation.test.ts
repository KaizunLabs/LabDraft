import { describe, expect, it } from "vitest";
import {
  validate,
  validateCodeStudio,
  validateGeneralPractical,
  validateProgrammingLab
} from "@/lib/ai/validation";
import type { PracticalResult } from "@/lib/ai-types";
import type { GeneralPracticalResult } from "@/lib/general-practical";

/**
 * AI Quality Engine coverage. Each block corresponds to a required detection
 * from the Phase 1.1 spec; the shared "contract" block pins the return shape
 * every validator must honour.
 */

// A complete, healthy Programming Lab result to mutate per test.
function goodProgramming(): PracticalResult {
  return {
    aim: "Write a Python program to add two numbers provided by the user.",
    theory:
      "Addition combines two operands into their arithmetic sum. In Python the + operator adds two numbers and print() displays the result to the user.",
    algorithm: "1. Read number a\n2. Read number b\n3. Compute sum = a + b\n4. Print sum",
    code: "a = int(input())\nb = int(input())\nsum = a + b\nprint(sum)",
    expectedOutput: "Enter a: 3\nEnter b: 4\n7",
    conclusion: "The program successfully adds two numbers and prints their sum, fulfilling the aim."
  };
}

function goodGeneral(): GeneralPracticalResult {
  return {
    sections: [
      { title: "Aim", content: "To verify Ohm's law using a voltmeter and ammeter." },
      {
        title: "Theory",
        content:
          "Ohm's law states V = I * R for a conductor at constant temperature; a graph of voltage against current is a straight line whose slope is the resistance."
      },
      { title: "Apparatus", content: "Resistor, voltmeter, ammeter, battery, rheostat, connecting wires." },
      { title: "Procedure", content: "1. Connect the circuit.\n2. Vary the rheostat.\n3. Record V and I." },
      {
        title: "Observations",
        content: "Reading 1: V = 2.0 volts, I = 0.20 amperes.\nReading 2: V = 4.0 volts, I = 0.41 amperes.",
        figure: { caption: "Readings", spec: { tool: "table", title: "V-I", columns: ["V", "I"], rows: [["2.0", "0.20"]] } }
      },
      { title: "Result", content: "The V-I graph is linear, verifying Ohm's law; measured resistance ≈ 10 ohms." },
      { title: "Precautions", content: "Ensure tight connections and avoid overheating the resistor." },
      { title: "Viva Questions", content: "Q1: State Ohm's law.\nA: V = I R." }
    ]
  };
}

// ─────────────────────────────────────────────────────────────────────────
describe("validation result contract", () => {
  it("a healthy programming result passes with a perfect score and empty lists", () => {
    const r = validateProgrammingLab(goodProgramming(), { language: "Python" });
    expect(r.passed).toBe(true);
    expect(r.score).toBe(100);
    expect(r.issues).toEqual([]);
    expect(r.missingSections).toEqual([]);
    // The six required keys are always present.
    expect(Object.keys(r).sort()).toEqual(
      ["issues", "missingSections", "passed", "repairSuggestions", "score", "warnings"].sort()
    );
  });

  it("warnings never fail the result and only dent the score", () => {
    const result = goodProgramming();
    // Output written for a different program → soft warning, still passes.
    result.expectedOutput = "zzz qqq vvv unrelated tokens only";
    const r = validateProgrammingLab(result, { language: "Python" });
    expect(r.warnings.length).toBeGreaterThan(0);
    expect(r.passed).toBe(true);
    expect(r.score).toBeLessThan(100);
    expect(r.score).toBeGreaterThan(80);
  });

  it("issues fail the result and cut the score harder", () => {
    const result = goodProgramming();
    delete result.theory;
    const r = validateProgrammingLab(result, { language: "Python" });
    expect(r.passed).toBe(false);
    expect(r.score).toBeLessThan(90);
  });

  it("dispatches by kind to the right validator", () => {
    expect(validate({ kind: "programming-lab", result: goodProgramming(), options: { language: "Python" } }).passed).toBe(true);
    expect(validate({ kind: "general-practical", result: goodGeneral() }).passed).toBe(true);
    expect(validate({ kind: "code-studio", result: { code: "print(1)", output: "1" } }).passed).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe("Programming Lab — required detections", () => {
  it("detects missing theory", () => {
    const result = goodProgramming();
    delete result.theory;
    const r = validateProgrammingLab(result);
    expect(r.passed).toBe(false);
    expect(r.missingSections).toContain("theory");
    expect(r.issues.some((i) => i.code === "missing-section" && i.section === "theory")).toBe(true);
  });

  it("detects missing output (neither expectedOutput nor steps)", () => {
    const result = goodProgramming();
    delete result.expectedOutput;
    const r = validateProgrammingLab(result);
    expect(r.passed).toBe(false);
    expect(r.missingSections).toContain("output");
  });

  it("accepts a terminal-environment output supplied via steps[]", () => {
    const result = goodProgramming();
    delete result.expectedOutput;
    result.steps = [
      { command: "python add.py", observation: "7", screenshotHint: null }
    ];
    const r = validateProgrammingLab(result, { language: "Python" });
    expect(r.missingSections).not.toContain("output");
  });

  it("detects a broken code block (unbalanced fence)", () => {
    const result = goodProgramming();
    result.code = "```python\na = 1\nprint(a)";
    const r = validateProgrammingLab(result, { language: "Python" });
    expect(r.passed).toBe(false);
    expect(r.issues.some((i) => i.code === "broken-code-block")).toBe(true);
  });

  it("detects placeholder text (TODO / insert code here / lorem ipsum)", () => {
    for (const stub of ["// TODO: implement this", "insert code here", "Lorem ipsum dolor sit amet"]) {
      const result = goodProgramming();
      result.code = stub;
      const r = validateProgrammingLab(result, { language: "Python" });
      expect(r.passed, stub).toBe(false);
      expect(r.issues.some((i) => i.code === "placeholder"), stub).toBe(true);
    }
  });

  it("does not false-positive TODO inside a legitimate sentence", () => {
    const result = goodProgramming();
    result.aim = "Write a program to manage a todo list of daily tasks.";
    const r = validateProgrammingLab(result, { language: "Python" });
    // "todo list" is not the standalone TODO marker.
    expect(r.issues.some((i) => i.code === "placeholder")).toBe(false);
  });

  it("warns when the code language does not match the selection", () => {
    const result = goodProgramming();
    result.code = 'public class Main { public static void main(String[] a){ System.out.println("hi"); } }';
    const r = validateProgrammingLab(result, { language: "Python" });
    expect(r.warnings.some((w) => w.code === "language-mismatch")).toBe(true);
    // Heuristic → warning, not a hard failure.
    expect(r.passed).toBe(true);
  });

  it("detects an empty conclusion", () => {
    const result = goodProgramming();
    result.conclusion = "   ";
    const r = validateProgrammingLab(result);
    expect(r.passed).toBe(false);
    expect(r.missingSections).toContain("conclusion");
  });

  it("warns when output does not reference the code", () => {
    const result = goodProgramming();
    result.expectedOutput = "totally unrelated banana elephant xylophone";
    const r = validateProgrammingLab(result, { language: "Python" });
    expect(r.warnings.some((w) => w.code === "output-code-mismatch")).toBe(true);
  });

  it("only requires the sections that were requested", () => {
    // A code-only + output request must not fail for absent theory/algorithm.
    const result: PracticalResult = {
      aim: "Add two integers and print the sum.",
      code: "print(1 + 1)",
      expectedOutput: "2"
    };
    const r = validateProgrammingLab(result, { language: "Python", sections: ["aim", "code", "output"] });
    expect(r.passed).toBe(true);
    expect(r.missingSections).toEqual([]);
  });

  it("warns on a missing import (heuristic, soft)", () => {
    const result = goodProgramming();
    result.code = "print(math.sqrt(16))";
    const r = validateProgrammingLab(result, { language: "Python" });
    expect(r.warnings.some((w) => w.code === "missing-import")).toBe(true);
  });

  it("rejects blocking stdin when the transcript has no represented inputs", () => {
    const result = goodProgramming();
    const r = validateProgrammingLab(result, {
      language: "Python",
      programInputs: []
    });

    expect(r.passed).toBe(false);
    expect(r.issues.some((issue) => issue.code === "unrepresented-program-input")).toBe(true);
    expect(
      validateProgrammingLab(result, { language: "Python", programInputs: ["3", "4"] }).passed
    ).toBe(true);
  });

  it("rejects hard-coded code when an interactive practical was requested", () => {
    const result = goodProgramming();
    result.code = "System.out.println(12 + 7);";
    const rejected = validateProgrammingLab(result, {
      language: "Java",
      programInputs: ["12", "7"],
      requireInteractiveInput: true
    });
    expect(rejected.passed).toBe(false);
    expect(rejected.issues.some((issue) => issue.code === "missing-interactive-input")).toBe(true);

    result.code = "import java.util.Scanner; class Main { public static void main(String[] a) { Scanner in = new Scanner(System.in); System.out.println(in.nextInt() + in.nextInt()); } }";
    expect(validateProgrammingLab(result, {
      language: "Java",
      programInputs: ["12", "7"],
      requireInteractiveInput: true
    }).passed).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe("General Practical — required detections", () => {
  it("passes a complete general practical", () => {
    const r = validateGeneralPractical(goodGeneral());
    expect(r.passed).toBe(true);
    expect(r.issues).toEqual([]);
  });

  it("detects a missing observation table", () => {
    const result = goodGeneral();
    const obs = result.sections.find((s) => s.title === "Observations")!;
    delete obs.figure;
    const r = validateGeneralPractical(result);
    expect(r.warnings.some((w) => w.code === "missing-observation-table")).toBe(true);
  });

  it("detects a missing viva section", () => {
    const result = goodGeneral();
    result.sections = result.sections.filter((s) => s.title !== "Viva Questions");
    const r = validateGeneralPractical(result);
    expect(r.warnings.some((w) => w.code === "missing-expected-section" && w.section === "viva")).toBe(true);
  });

  it("fails when the required Aim is absent", () => {
    const result = goodGeneral();
    result.sections = result.sections.filter((s) => !/aim/i.test(s.title));
    const r = validateGeneralPractical(result);
    expect(r.passed).toBe(false);
    expect(r.missingSections).toContain("aim");
  });

  it("detects an empty section", () => {
    const result = goodGeneral();
    result.sections[1].content = "";
    const r = validateGeneralPractical(result);
    expect(r.passed).toBe(false);
    expect(r.issues.some((i) => i.code === "empty-section")).toBe(true);
  });

  it("detects placeholder text in a section", () => {
    const result = goodGeneral();
    result.sections[1].content = "TODO: write the theory here.";
    const r = validateGeneralPractical(result);
    expect(r.passed).toBe(false);
    expect(r.issues.some((i) => i.code === "placeholder")).toBe(true);
  });

  it("warns when a formula section states no equation", () => {
    const result = goodGeneral();
    result.sections.push({ title: "Formula", content: "The resistance is found from the readings." });
    const r = validateGeneralPractical(result);
    expect(r.warnings.some((w) => w.code === "formula-missing-equation")).toBe(true);
  });

  it("warns when a conclusion is unrelated to the aim", () => {
    const result = goodGeneral();
    result.sections.find((s) => s.title === "Result")!.content =
      "Bananas elephants xylophones quokkas zeppelins unrelated tokens entirely.";
    const r = validateGeneralPractical(result);
    expect(r.warnings.some((w) => w.code === "conclusion-aim-mismatch")).toBe(true);
  });

  it("handles a result with no sections at all", () => {
    const r = validateGeneralPractical({ sections: [] });
    expect(r.passed).toBe(false);
    expect(r.missingSections).toContain("sections");
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe("Code Studio — required detections", () => {
  it("passes valid code + output", () => {
    const r = validateCodeStudio({ code: "def add(a,b):\n  return a+b\nprint(add(2,3))", output: "5" }, { language: "Python" });
    expect(r.passed).toBe(true);
  });

  it("detects missing code", () => {
    const r = validateCodeStudio({ output: "5" });
    expect(r.passed).toBe(false);
    expect(r.missingSections).toContain("code");
  });

  it("detects missing output", () => {
    const r = validateCodeStudio({ code: "print(1)" });
    expect(r.passed).toBe(false);
    expect(r.missingSections).toContain("output");
  });

  it("detects placeholder code", () => {
    const r = validateCodeStudio({ code: "# your code here", output: "" });
    expect(r.issues.some((i) => i.code === "placeholder")).toBe(true);
  });

  it("warns on stack inconsistency", () => {
    const r = validateCodeStudio(
      { code: "print('hello')", output: "hello" },
      { stack: ["Python", "PostgreSQL"] }
    );
    expect(r.warnings.some((w) => w.code === "stack-inconsistent")).toBe(true);
  });

  it("warns on file inconsistency between code and output", () => {
    const r = validateCodeStudio({
      code: "print(open('data.txt').read())",
      output: "loaded records from results.csv"
    });
    expect(r.warnings.some((w) => w.code === "file-inconsistent")).toBe(true);
  });

  it("warns when an explicitly-supplied explanation is empty", () => {
    const r = validateCodeStudio({ code: "print(1)", output: "1", explanation: "   " });
    expect(r.warnings.some((w) => w.code === "empty-explanation")).toBe(true);
  });
});
