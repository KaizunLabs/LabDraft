import { describe, expect, it } from "vitest";
import {
  extractJson,
  validateCodeStudioInput,
  validateGenerateInput,
  validateParsePracticalsInput
} from "@/lib/api-security";

describe("validateGenerateInput", () => {
  const valid = {
    subject: "Data Structures",
    practicalNumber: 3,
    aim: "Implement a stack using arrays.",
    language: "Python"
  };

  it("accepts valid input", () => {
    const result = validateGenerateInput(valid);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.subject).toBe("Data Structures");
      expect(result.data.language).toBe("Python");
    }
  });

  it("accepts any resolved custom language name (client resolves 'Other' before sending)", () => {
    const result = validateGenerateInput({ ...valid, language: "Rust" });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.language).toBe("Rust");
    expect(validateGenerateInput({ ...valid, language: "Brainfuck" }).ok).toBe(true);
    expect(validateGenerateInput({ ...valid, language: "python" }).ok).toBe(true);
  });

  it("rejects empty, overlong, or unsafe language names", () => {
    expect(validateGenerateInput({ ...valid, language: "" }).ok).toBe(false);
    expect(validateGenerateInput({ ...valid, language: "   " }).ok).toBe(false);
    expect(validateGenerateInput({ ...valid, language: "a".repeat(51) }).ok).toBe(false);
    expect(validateGenerateInput({ ...valid, language: "Rust<script>" }).ok).toBe(false);
    expect(validateGenerateInput({ ...valid, language: "a".repeat(50) }).ok).toBe(true);
  });

  it("rejects out-of-range practical numbers", () => {
    expect(validateGenerateInput({ ...valid, practicalNumber: 0 }).ok).toBe(false);
    expect(validateGenerateInput({ ...valid, practicalNumber: 101 }).ok).toBe(false);
  });

  it("rejects overlong aims and subjects", () => {
    expect(validateGenerateInput({ ...valid, aim: "x".repeat(501) }).ok).toBe(false);
    expect(validateGenerateInput({ ...valid, subject: "x".repeat(101) }).ok).toBe(false);
  });

  it("rejects non-object bodies", () => {
    expect(validateGenerateInput(null).ok).toBe(false);
    expect(validateGenerateInput("hi").ok).toBe(false);
  });
});

describe("validateCodeStudioInput", () => {
  it("requires code in simulate mode", () => {
    expect(validateCodeStudioInput({ mode: "simulate", language: "Python" }).ok).toBe(false);
    expect(
      validateCodeStudioInput({ mode: "simulate", language: "Python", code: "print(1)" }).ok
    ).toBe(true);
  });

  it("requires prompt in generate mode", () => {
    expect(validateCodeStudioInput({ mode: "generate", language: "Java" }).ok).toBe(false);
    expect(
      validateCodeStudioInput({ mode: "generate", language: "Java", prompt: "reverse a string" }).ok
    ).toBe(true);
  });

  it("rejects unknown languages and modes", () => {
    expect(validateCodeStudioInput({ mode: "simulate", language: "Rust", code: "x" }).ok).toBe(false);
    expect(validateCodeStudioInput({ mode: "run", language: "Python", code: "x" }).ok).toBe(false);
  });
});

describe("validateParsePracticalsInput", () => {
  it("accepts plain text and rejects empty/oversized text", () => {
    expect(validateParsePracticalsInput({ text: "Practical 1: do a thing" }).ok).toBe(true);
    expect(validateParsePracticalsInput({ text: "   " }).ok).toBe(false);
    expect(validateParsePracticalsInput({ text: "x".repeat(101 * 1024) }).ok).toBe(false);
  });

  it("rejects text with null bytes", () => {
    expect(validateParsePracticalsInput({ text: "abc\0def" }).ok).toBe(false);
  });
});

describe("extractJson", () => {
  it("strips markdown fences", () => {
    expect(extractJson('```json\n{"a":1}\n```')).toBe('{"a":1}');
  });

  it("extracts the object from surrounding prose", () => {
    expect(extractJson('Here you go: {"a":1} hope that helps!')).toBe('{"a":1}');
  });

  it("returns nested objects intact", () => {
    const json = '{"a":{"b":2},"c":[1,2]}';
    expect(extractJson(json)).toBe(json);
  });
});
