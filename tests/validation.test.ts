import { describe, expect, it } from "vitest";
import {
  validateAim,
  validateBulkAims,
  validateBulkGeneralTitles,
  validateBulkForm,
  validateGeneralForm,
  validateLanguage,
  validatePracticalNumber,
  validateSingleForm,
  validateStack,
  validateSubject
} from "@/lib/validation";
import { GENERAL_CATEGORIES } from "@/lib/general-practical";
import { validateCustomLanguageName } from "@/lib/language";
import { MAX_PROGRAMMING_AIM_LENGTH } from "@/lib/ai-types";

describe("validateSubject", () => {
  it("rejects empty and whitespace-only", () => {
    expect(validateSubject("")).toMatch(/required/i);
    expect(validateSubject("   ")).toMatch(/required/i);
    expect(validateSubject("\t\n  ")).toMatch(/required/i);
  });
  it("accepts a trimmed-valid value", () => {
    expect(validateSubject("  Data Structures  ")).toBeNull();
  });
  it("rejects over the 100-char cap (matches the server's own bound)", () => {
    expect(validateSubject("a".repeat(101))).toMatch(/too long/i);
    expect(validateSubject("a".repeat(100))).toBeNull();
  });
});

describe("validateAim", () => {
  it("rejects empty and whitespace-only", () => {
    expect(validateAim("")).toMatch(/required/i);
    expect(validateAim("   ")).toMatch(/required/i);
  });
  it("accepts a valid value", () => {
    expect(validateAim("Implement bubble sort.")).toBeNull();
  });
  it("accepts a detailed assignment and rejects input beyond the shared cap", () => {
    expect(validateAim("a".repeat(900))).toBeNull();
    expect(validateAim("a".repeat(MAX_PROGRAMMING_AIM_LENGTH))).toBeNull();
    expect(validateAim("a".repeat(MAX_PROGRAMMING_AIM_LENGTH + 1))).toMatch(/too long/i);
  });
});

describe("validateBulkAims", () => {
  it("accepts seven detailed aims including the previously rejected lengths", () => {
    const aims = Array.from({ length: 7 }, (_, index) => ({ number: index + 1, aim: "a".repeat(550 + index * 55) }));
    expect(validateBulkAims(aims)).toBeUndefined();
  });

  it("identifies every invalid practical before any generation request", () => {
    const error = validateBulkAims([
      { number: 1, aim: "Valid aim" },
      { number: 2, aim: "a".repeat(MAX_PROGRAMMING_AIM_LENGTH + 1) },
      { number: 3, aim: " " }
    ]);
    expect(error).toContain("#2, #3");
    expect(error).toMatch(/No generation requests were sent/);
  });
});

describe("validateBulkGeneralTitles", () => {
  it("catches parsed titles longer than the General API accepts", () => {
    expect(validateBulkGeneralTitles([{ number: 1, title: "a".repeat(201) }])).toContain("#1");
    expect(validateBulkGeneralTitles([{ number: 1, title: "a".repeat(200) }])).toBeUndefined();
  });
});

describe("validateLanguage", () => {
  it("accepts every real dropdown option", () => {
    for (const l of ["Python", "C", "C++", "Java", "HTML/CSS", "SQL", "Other"]) {
      expect(validateLanguage(l)).toBeNull();
    }
  });
  it("rejects an empty or unknown value", () => {
    expect(validateLanguage("")).toMatch(/valid programming language/i);
    expect(validateLanguage("Rust")).toMatch(/valid programming language/i);
  });
});

describe("validatePracticalNumber", () => {
  it("rejects non-finite (e.g. the classic clear-to-empty NaN case)", () => {
    expect(validatePracticalNumber(NaN)).toMatch(/required/i);
  });
  it("rejects zero and negative", () => {
    expect(validatePracticalNumber(0)).toMatch(/at least 1/i);
    expect(validatePracticalNumber(-5)).toMatch(/at least 1/i);
  });
  it("rejects non-integers", () => {
    expect(validatePracticalNumber(1.5)).toMatch(/whole number/i);
  });
  it("rejects over the 100 cap (matches the server's own bound)", () => {
    expect(validatePracticalNumber(101)).toMatch(/too large/i);
    expect(validatePracticalNumber(100)).toBeNull();
  });
  it("accepts a normal value", () => {
    expect(validatePracticalNumber(1)).toBeNull();
    expect(validatePracticalNumber(42)).toBeNull();
  });
});

describe("validateSingleForm", () => {
  it("returns no errors for a fully valid form", () => {
    const errors = validateSingleForm({
      subject: "Data Structures",
      aim: "Implement a stack.",
      language: "Python",
      practicalNumber: 1,
      customLanguage: ""
    });
    expect(Object.keys(errors)).toHaveLength(0);
  });

  it("returns one keyed error per invalid field, all at once", () => {
    const errors = validateSingleForm({
      subject: "",
      aim: "",
      language: "",
      practicalNumber: NaN,
      customLanguage: ""
    });
    expect(Object.keys(errors).sort()).toEqual(["aim", "language", "practicalNumber", "subject"]);
  });

  it("trims before validating — trailing/leading whitespace alone is not valid content", () => {
    const errors = validateSingleForm({
      subject: "   ",
      aim: "  \n  ",
      language: "Python",
      practicalNumber: 1,
      customLanguage: ""
    });
    expect(errors.subject).toBeDefined();
    expect(errors.aim).toBeDefined();
  });

  it("requires customLanguage only when language is 'Other'", () => {
    const withOther = validateSingleForm({
      subject: "Data Structures",
      aim: "Implement a stack.",
      language: "Other",
      practicalNumber: 1,
      customLanguage: ""
    });
    expect(withOther.customLanguage).toMatch(/enter a programming language/i);

    const withOtherFilled = validateSingleForm({
      subject: "Data Structures",
      aim: "Implement a stack.",
      language: "Other",
      practicalNumber: 1,
      customLanguage: "Rust"
    });
    expect(Object.keys(withOtherFilled)).toHaveLength(0);
  });
});

describe("validateStack", () => {
  it("rejects fewer than 2 or more than 4 technologies", () => {
    expect(validateStack([])).toMatch(/at least 2/i);
    expect(validateStack(["Python"])).toMatch(/at least 2/i);
    expect(validateStack(["Python", "Flask", "HTML", "CSS", "SQL"])).toMatch(/at most 4/i);
  });
  it("rejects duplicates", () => {
    expect(validateStack(["Python", "Python"])).toMatch(/duplicate/i);
  });
  it("rejects unknown technologies", () => {
    expect(validateStack(["Python", "Brainfuck"])).toMatch(/valid technologies/i);
  });
  it("accepts 2-4 known, distinct technologies", () => {
    expect(validateStack(["React", "Node.js"])).toBeNull();
    expect(validateStack(["React", "Node.js", "Express.js", "MongoDB"])).toBeNull();
  });
});

describe("validateSingleForm in Technology Stack mode", () => {
  it("validates the stack instead of the language select, and skips customLanguage", () => {
    const errors = validateSingleForm({
      subject: "Web Dev",
      aim: "Build a full-stack app.",
      language: "Python",
      practicalNumber: 1,
      customLanguage: "",
      generationMode: "stack",
      stack: ["React"]
    });
    expect(errors.stack).toMatch(/at least 2/i);
    expect(errors.language).toBeUndefined();
    expect(errors.customLanguage).toBeUndefined();
  });

  it("passes with a valid 2-4 technology stack", () => {
    const errors = validateSingleForm({
      subject: "Web Dev",
      aim: "Build a full-stack app.",
      language: "Python",
      practicalNumber: 1,
      customLanguage: "",
      generationMode: "stack",
      stack: ["React", "Node.js", "MongoDB"]
    });
    expect(Object.keys(errors)).toHaveLength(0);
  });

  it("defaults to single-mode validation when generationMode is omitted (back-compat)", () => {
    const errors = validateSingleForm({
      subject: "Data Structures",
      aim: "Implement a stack.",
      language: "Python",
      practicalNumber: 1,
      customLanguage: ""
    });
    expect(Object.keys(errors)).toHaveLength(0);
  });
});

describe("validateBulkForm", () => {
  it("validates only subject + language (per-method checks live in the hook)", () => {
    const errors = validateBulkForm({ subject: "", language: "NotALanguage", customLanguage: "" });
    expect(Object.keys(errors).sort()).toEqual(["language", "subject"]);
  });
  it("passes for a valid subject + language", () => {
    expect(
      Object.keys(validateBulkForm({ subject: "Algorithms", language: "Java", customLanguage: "" }))
    ).toHaveLength(0);
  });
  it("requires customLanguage only when language is 'Other'", () => {
    const errors = validateBulkForm({ subject: "Algorithms", language: "Other", customLanguage: "  " });
    expect(errors.customLanguage).toMatch(/enter a programming language/i);
  });
});

describe("validateCustomLanguageName", () => {
  it("is a no-op unless language is 'Other'", () => {
    expect(validateCustomLanguageName("Python", "")).toBeNull();
    expect(validateCustomLanguageName("Python", "anything")).toBeNull();
  });
  it("requires a non-empty, trimmed value when language is 'Other'", () => {
    expect(validateCustomLanguageName("Other", "")).toMatch(/required|enter/i);
    expect(validateCustomLanguageName("Other", "   ")).toMatch(/required|enter/i);
    expect(validateCustomLanguageName("Other", "  Rust  ")).toBeNull();
  });
  it("rejects over the 50-char cap", () => {
    expect(validateCustomLanguageName("Other", "a".repeat(51))).toMatch(/too long/i);
    expect(validateCustomLanguageName("Other", "a".repeat(50))).toBeNull();
  });
  it("rejects characters outside the safe language-name charset", () => {
    expect(validateCustomLanguageName("Other", "Rust<script>")).toMatch(/valid language name/i);
    expect(validateCustomLanguageName("Other", "Rust; DROP TABLE")).toMatch(/valid language name/i);
  });
  it("accepts real-world language names with special punctuation", () => {
    for (const lang of ["C++", "C#", "F#", "Objective-C", "HTML/CSS", "Assembly"]) {
      expect(validateCustomLanguageName("Other", lang)).toBeNull();
    }
  });
});

describe("validateGeneralForm", () => {
  const valid = {
    category: "physics",
    subject: "Physics",
    practicalNumber: 1,
    title: "To verify Ohm's Law",
    aim: "",
    instructions: ""
  };

  it("accepts a valid form (aim and instructions optional)", () => {
    expect(validateGeneralForm(valid)).toEqual({});
  });

  it("rejects an unknown category", () => {
    const errors = validateGeneralForm({ ...valid, category: "nope" });
    expect(errors.category).toMatch(/valid category/i);
  });

  it("rejects a subject that belongs to the other category", () => {
    const errors = validateGeneralForm({ ...valid, subject: "Operating Systems" });
    expect(errors.subject).toMatch(/valid subject/i);
  });

  it("accepts every configured subject under its own category", () => {
    for (const cat of GENERAL_CATEGORIES) {
      for (const subject of cat.subjects) {
        expect(
          validateGeneralForm({ ...valid, category: cat.id, subject })
        ).toEqual({});
      }
    }
  });

  it("requires a title and enforces its cap", () => {
    expect(validateGeneralForm({ ...valid, title: "  " }).title).toMatch(/required/i);
    expect(validateGeneralForm({ ...valid, title: "a".repeat(201) }).title).toMatch(/too long/i);
    expect(validateGeneralForm({ ...valid, title: "a".repeat(200) })).toEqual({});
  });

  it("enforces the optional fields' caps without requiring them", () => {
    expect(validateGeneralForm({ ...valid, aim: "a".repeat(501) }).aim).toMatch(/too long/i);
    expect(validateGeneralForm({ ...valid, instructions: "a".repeat(1001) }).instructions).toMatch(/too long/i);
  });

  it("validates the practical number with the shared rule", () => {
    expect(validateGeneralForm({ ...valid, practicalNumber: 0 }).practicalNumber).toMatch(/at least 1/i);
    expect(validateGeneralForm({ ...valid, practicalNumber: NaN }).practicalNumber).toMatch(/required/i);
  });
});
