import { describe, expect, it } from "vitest";
import {
  buildExecutionDescriptor,
  extractJavaPublicClassName,
  reconcileExecutionFigures
} from "@/lib/execution-contract";
import type { PracticalResult } from "@/lib/ai-types";

describe("execution contract", () => {
  it("derives the Java filename and command from the public class", () => {
    const code = "public final class WordLadder { public static void main(String[] args) {} }";
    const execution = buildExecutionDescriptor({
      practicalNumber: 3,
      language: "Java",
      code,
      environment: "powershell",
      terminalOs: "windows"
    });

    expect(extractJavaPublicClassName(code)).toBe("WordLadder");
    expect(execution).toMatchObject({
      filename: "WordLadder.java",
      entryPoint: "WordLadder",
      command: "javac WordLadder.java; java WordLadder"
    });
  });

  it("uses shell-appropriate chaining and executable paths", () => {
    expect(
      buildExecutionDescriptor({ practicalNumber: 2, language: "C", environment: "bash" }).command
    ).toBe("gcc practical2.c -o practical2 && ./practical2");
    expect(
      buildExecutionDescriptor({
        practicalNumber: 2,
        language: "C++",
        environment: "cmd",
        terminalOs: "windows"
      }).command
    ).toBe("g++ practical2.cpp -o practical2.exe && .\\practical2.exe");
  });

  it("preserves represented stdin values", () => {
    expect(
      buildExecutionDescriptor({
        practicalNumber: 1,
        language: "Python",
        programInputs: ["abcabcbb"]
      }).inputLines
    ).toEqual(["abcabcbb"]);
  });

  it("drops a duplicate console figure and canonicalizes a VS Code figure", () => {
    const result: PracticalResult = {
      code: "public class Main {}",
      expectedOutput: "true",
      figures: [
        {
          section: "output",
          caption: "Figure: Console output",
          spec: { tool: "console", title: "Output", command: "wrong", stdout: "true" }
        },
        {
          section: "code",
          caption: "Figure: Source code",
          spec: {
            tool: "vscode",
            filename: "wrong.java",
            language: "Java",
            code: "wrong",
            terminalOutput: "wrong"
          }
        }
      ]
    };
    const execution = buildExecutionDescriptor({
      practicalNumber: 1,
      language: "Java",
      code: result.code,
      environment: "ide"
    });
    const figures = reconcileExecutionFigures(result, "Java", execution);

    expect(figures).toHaveLength(1);
    expect(figures?.[0].spec).toMatchObject({
      tool: "vscode",
      filename: "Main.java",
      code: result.code,
      terminalOutput: "true"
    });
  });
});
