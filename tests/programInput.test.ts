import { describe, expect, it } from "vitest";
import {
  codeReadsProgramInput,
  resolveProgramInputBehavior
} from "@/lib/program-input";

describe("program input behavior", () => {
  it("treats app-like aims as interactive in auto mode", () => {
    expect(resolveProgramInputBehavior("auto", "Build a complex calculator in Java.")).toBe("interactive");
    expect(resolveProgramInputBehavior("auto", "Create a menu-driven banking system.")).toBe("interactive");
    expect(resolveProgramInputBehavior("auto", "Accept two numbers from the user and add them.")).toBe("interactive");
  });

  it("keeps algorithm demonstrations fixed unless the aim asks for input", () => {
    expect(resolveProgramInputBehavior("auto", "Implement merge sort for an integer array.")).toBe("fixed");
    expect(resolveProgramInputBehavior("auto", "Demonstrate Dijkstra's algorithm with predefined data.")).toBe("fixed");
  });

  it("respects an explicit setting", () => {
    expect(resolveProgramInputBehavior("fixed", "Build a calculator.")).toBe("fixed");
    expect(resolveProgramInputBehavior("interactive", "Demonstrate merge sort.")).toBe("interactive");
  });

  it("recognizes standard input APIs across common languages", () => {
    expect(codeReadsProgramInput("value = input('Value: ')")).toBe(true);
    expect(codeReadsProgramInput("Scanner in = new Scanner(System.in);")).toBe(true);
    expect(codeReadsProgramInput("scanf(\"%d\", &value);")).toBe(true);
    expect(codeReadsProgramInput("std::cin >> value;")).toBe(true);
    expect(codeReadsProgramInput("const value = 12;")).toBe(false);
  });
});
