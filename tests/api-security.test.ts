import { describe, expect, it } from "vitest";
import {
  extractJson,
  validateCodeStudioInput,
  validateGeneralGenerateInput,
  validateGenerateInput,
  validateParsePracticalsInput
} from "@/lib/api-security";
import { MAX_PROGRAMMING_AIM_LENGTH } from "@/lib/ai-types";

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
    expect(validateGenerateInput({ ...valid, aim: "x".repeat(900) }).ok).toBe(true);
    expect(validateGenerateInput({ ...valid, aim: "x".repeat(MAX_PROGRAMMING_AIM_LENGTH) }).ok).toBe(true);
    const tooLong = validateGenerateInput({ ...valid, aim: "x".repeat(MAX_PROGRAMMING_AIM_LENGTH + 1) });
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.error).toMatch(/Aim is too long/);
    expect(validateGenerateInput({ ...valid, subject: "x".repeat(101) }).ok).toBe(false);
  });

  it("rejects non-object bodies", () => {
    expect(validateGenerateInput(null).ok).toBe(false);
    expect(validateGenerateInput("hi").ok).toBe(false);
  });

  it("accepts a Technology Stack join and rejects malformed ones", () => {
    expect(validateGenerateInput({ ...valid, language: "React + Node.js + MongoDB" }).ok).toBe(true);
    // Duplicate technology in the stack.
    expect(validateGenerateInput({ ...valid, language: "Python + Python" }).ok).toBe(false);
    // Over the 4-technology cap.
    expect(
      validateGenerateInput({ ...valid, language: "Python + Flask + HTML + CSS + SQL" }).ok
    ).toBe(false);
    // One unknown technology in an otherwise-valid stack — a stack-shaped
    // string (contains " + ") is checked against the known list, not the
    // permissive free-text pattern single-mode custom languages use.
    expect(validateGenerateInput({ ...valid, language: "Python + Brainfuck" }).ok).toBe(false);
  });

  it("accepts optional programInputs within the length cap and rejects oversized ones", () => {
    const withInputs = validateGenerateInput({ ...valid, programInputs: "10\n25\nHello World" });
    expect(withInputs.ok).toBe(true);
    if (withInputs.ok) expect(withInputs.data.programInputs).toBe("10\n25\nHello World");

    expect(validateGenerateInput({ ...valid, programInputs: "x".repeat(1001) }).ok).toBe(false);
    expect(validateGenerateInput({ ...valid, programInputs: "x".repeat(1000) }).ok).toBe(true);

    // Omitted entirely is still valid (opt-in feature).
    const withoutInputs = validateGenerateInput(valid);
    expect(withoutInputs.ok).toBe(true);
    if (withoutInputs.ok) expect(withoutInputs.data.programInputs).toBeUndefined();
  });

  it("accepts input behavior settings and defaults unknown values to auto", () => {
    const interactive = validateGenerateInput({ ...valid, programInputMode: "interactive" });
    expect(interactive.ok).toBe(true);
    if (interactive.ok) expect(interactive.data.programInputMode).toBe("interactive");

    const fixed = validateGenerateInput({ ...valid, programInputMode: "fixed" });
    expect(fixed.ok).toBe(true);
    if (fixed.ok) expect(fixed.data.programInputMode).toBe("fixed");

    const fallback = validateGenerateInput({ ...valid, programInputMode: "unsafe-value" });
    expect(fallback.ok).toBe(true);
    if (fallback.ok) expect(fallback.data.programInputMode).toBe("auto");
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
    expect(validateCodeStudioInput({ mode: "simulate", language: "Brainfuck", code: "x" }).ok).toBe(
      false
    );
    expect(validateCodeStudioInput({ mode: "run", language: "Python", code: "x" }).ok).toBe(false);
  });

  it("accepts any technology from the expanded list, including newer additions", () => {
    expect(validateCodeStudioInput({ mode: "simulate", language: "Rust", code: "x" }).ok).toBe(true);
    expect(
      validateCodeStudioInput({ mode: "generate", language: "Kotlin", prompt: "hi" }).ok
    ).toBe(true);
  });

  it("accepts a Technology Stack join (2-4 known technologies) and rejects malformed ones", () => {
    expect(
      validateCodeStudioInput({ mode: "generate", language: "React + Node.js + MongoDB", prompt: "hi" })
        .ok
    ).toBe(true);
    // Duplicate technology in the stack.
    expect(
      validateCodeStudioInput({ mode: "generate", language: "Python + Python", prompt: "hi" }).ok
    ).toBe(false);
    // Over the 4-technology cap.
    expect(
      validateCodeStudioInput({
        mode: "generate",
        language: "Python + Flask + HTML + CSS + SQL",
        prompt: "hi"
      }).ok
    ).toBe(false);
    // One unknown technology in an otherwise-valid stack.
    expect(
      validateCodeStudioInput({ mode: "generate", language: "Python + Brainfuck", prompt: "hi" }).ok
    ).toBe(false);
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

describe("validateGeneralGenerateInput", () => {
  const valid = {
    category: "physics",
    subject: "Physics",
    practicalNumber: 2,
    title: "To verify Ohm's Law using a voltmeter and ammeter"
  };

  it("accepts valid input without the optional fields", () => {
    const result = validateGeneralGenerateInput(valid);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.subject).toBe("Physics");
      expect(result.data.aim).toBeUndefined();
      expect(result.data.instructions).toBeUndefined();
    }
  });

  it("accepts and trims the optional fields", () => {
    const result = validateGeneralGenerateInput({
      ...valid,
      aim: "  To verify V = I*R.  ",
      instructions: "  Include a 5-reading observation table.  "
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.aim).toBe("To verify V = I*R.");
      expect(result.data.instructions).toBe("Include a 5-reading observation table.");
    }
  });

  it("treats blank optional fields as absent", () => {
    const result = validateGeneralGenerateInput({ ...valid, aim: "   ", instructions: "" });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.aim).toBeUndefined();
      expect(result.data.instructions).toBeUndefined();
    }
  });

  it("rejects an unknown category and a cross-category subject", () => {
    expect(validateGeneralGenerateInput({ ...valid, category: "nope" }).ok).toBe(false);
    expect(validateGeneralGenerateInput({ ...valid, subject: "Microbiology" }).ok).toBe(false);
    expect(
      validateGeneralGenerateInput({ ...valid, category: "life-sciences", subject: "Microbiology" })
        .ok
    ).toBe(true);
  });

  it("rejects a subject that moved to the Engineering Lab Manual", () => {
    // The server must not accept a General request for a subject General no
    // longer offers, whichever category is claimed for it.
    for (const category of ["physics", "life-sciences", "computer-engineering"]) {
      expect(
        validateGeneralGenerateInput({ ...valid, category, subject: "Operating Systems" }).ok,
        category
      ).toBe(false);
    }
  });

  it("rejects a subject not in the configuration at all", () => {
    expect(validateGeneralGenerateInput({ ...valid, subject: "Astrology" }).ok).toBe(false);
  });

  it("rejects missing/blank/over-cap title", () => {
    expect(validateGeneralGenerateInput({ ...valid, title: undefined }).ok).toBe(false);
    expect(validateGeneralGenerateInput({ ...valid, title: "   " }).ok).toBe(false);
    expect(validateGeneralGenerateInput({ ...valid, title: "a".repeat(201) }).ok).toBe(false);
    expect(validateGeneralGenerateInput({ ...valid, title: "a".repeat(200) }).ok).toBe(true);
  });

  it("rejects over-cap optional fields", () => {
    expect(validateGeneralGenerateInput({ ...valid, aim: "a".repeat(501) }).ok).toBe(false);
    expect(validateGeneralGenerateInput({ ...valid, instructions: "a".repeat(1001) }).ok).toBe(false);
  });

  it("rejects out-of-range practical numbers", () => {
    expect(validateGeneralGenerateInput({ ...valid, practicalNumber: 0 }).ok).toBe(false);
    expect(validateGeneralGenerateInput({ ...valid, practicalNumber: 101 }).ok).toBe(false);
    expect(validateGeneralGenerateInput({ ...valid, practicalNumber: "3" }).ok).toBe(true);
  });

  it("rejects non-object bodies", () => {
    expect(validateGeneralGenerateInput(null).ok).toBe(false);
    expect(validateGeneralGenerateInput("x").ok).toBe(false);
  });
});
