import { describe, expect, it } from "vitest";

import {
  DEFAULT_PER_PAGE,
  MAX_PAGE,
  MAX_PER_PAGE,
  buildSearchQuery,
  isUuid,
  parseListQuery,
  validateSaveInput,
  validateUpdateInput
} from "@/lib/practicals/validation";

const validSave = {
  labType: "programming",
  title: "Bubble Sort",
  subject: "Data Structures",
  language: "Python",
  generatedResult: { aim: "Sort an array" }
};

describe("buildSearchQuery — tsquery injection safety", () => {
  /**
   * to_tsquery parses its argument as an expression language, so `&`, `|`,
   * `!`, `(`, `)` and `:` are operators. Parameter binding does not help —
   * the injection would be *inside* the bound value. The defence is that
   * nothing but [a-z0-9] survives, which cannot express any tsquery syntax.
   */
  it("strips every tsquery operator character", () => {
    for (const hostile of [
      "a & b | c",
      "a:*|b:*",
      "!(everything)",
      "a <-> b",
      "'; drop table saved_practicals; --",
      "a'||'b"
    ]) {
      const result = buildSearchQuery(hostile);
      if (result !== null) {
        // Only alphanumeric tokens, the ' & ' joiner and a trailing ':*'.
        expect(result).toMatch(/^[a-z0-9]+(:\*)?( & [a-z0-9]+(:\*)?)*$/);
        expect(result).not.toMatch(/[|!()<>';\\]/);
      }
    }
  });

  it("produces a prefix query so partial words match", () => {
    expect(buildSearchQuery("prog")).toBe("prog:*");
  });

  it("ANDs multiple terms, prefixing only the last", () => {
    expect(buildSearchQuery("binary search")).toBe("binary & search:*");
  });

  it("returns null when nothing usable survives", () => {
    // Callers treat null as "no search filter", not "match nothing" — a
    // search box containing only punctuation should show everything.
    expect(buildSearchQuery("!!!")).toBeNull();
    expect(buildSearchQuery("   ")).toBeNull();
    expect(buildSearchQuery("")).toBeNull();
    expect(buildSearchQuery(null)).toBeNull();
    expect(buildSearchQuery(undefined)).toBeNull();
  });

  it("bounds token count and token length", () => {
    const many = buildSearchQuery("a b c d e f g h i j")!;
    expect(many.split(" & ").length).toBeLessThanOrEqual(6);

    const long = buildSearchQuery("x".repeat(200))!;
    expect(long.replace(":*", "").length).toBeLessThanOrEqual(40);
  });
});

describe("validateSaveInput", () => {
  it("accepts a well-formed practical", () => {
    const result = validateSaveInput(validSave);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.title).toBe("Bubble Sort");
      expect(result.data.metadata).toEqual({});
    }
  });

  it("rejects an unknown lab type", () => {
    expect(validateSaveInput({ ...validSave, labType: "quantum" }).ok).toBe(false);
  });

  it("rejects a blank or oversized title", () => {
    expect(validateSaveInput({ ...validSave, title: "   " }).ok).toBe(false);
    expect(validateSaveInput({ ...validSave, title: "x".repeat(301) }).ok).toBe(false);
  });

  it("requires generatedResult to be an object", () => {
    expect(validateSaveInput({ ...validSave, generatedResult: "text" }).ok).toBe(false);
    expect(validateSaveInput({ ...validSave, generatedResult: [1, 2] }).ok).toBe(false);
    expect(validateSaveInput({ ...validSave, generatedResult: undefined }).ok).toBe(false);
  });

  it("rejects an oversized payload with 413, matching the DB CHECK", () => {
    const huge = { blob: "x".repeat(1_100_000) };
    const result = validateSaveInput({ ...validSave, generatedResult: huge });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(413);
  });

  it("drops malformed AI provenance rather than failing the save", () => {
    // Provenance is advisory and never influences a decision, so bad values
    // must not cost the user their work.
    const result = validateSaveInput({ ...validSave, generationMs: "not a number", aiProvider: 42 });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.generationMs).toBeNull();
      expect(result.data.aiProvider).toBeNull();
    }
  });

  it("rejects non-objects", () => {
    for (const bad of [null, undefined, "x", 5, []]) {
      expect(validateSaveInput(bad).ok).toBe(false);
    }
  });
});

describe("validateUpdateInput", () => {
  it("accepts a partial update", () => {
    const result = validateUpdateInput({ title: "New title" });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.title).toBe("New title");
      // Unsupplied fields must stay absent so the SQL function carries the
      // previous version's values forward instead of nulling them.
      expect("subject" in result.data).toBe(false);
    }
  });

  it("rejects an empty update", () => {
    // Would otherwise mint a version that changes nothing.
    expect(validateUpdateInput({}).ok).toBe(false);
  });

  it("allows explicitly clearing an optional field", () => {
    const result = validateUpdateInput({ subject: null });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.subject).toBeNull();
  });
});

describe("parseListQuery", () => {
  const parse = (qs: string) => parseListQuery(new URLSearchParams(qs));

  it("applies sane defaults", () => {
    const q = parse("");
    expect(q.page).toBe(1);
    expect(q.perPage).toBe(DEFAULT_PER_PAGE);
    expect(q.sort).toBe("recent");
    expect(q.deleted).toBe(false);
    expect(q.search).toBeNull();
  });

  it("clamps rather than rejects out-of-range values", () => {
    // A malformed page is a client bug; answering with a 400 turns a cosmetic
    // problem into a broken screen.
    expect(parse("page=0").page).toBe(1);
    expect(parse("page=-5").page).toBe(1);
    expect(parse("page=abc").page).toBe(1);
    expect(parse(`page=${MAX_PAGE + 500}`).page).toBe(MAX_PAGE);
    expect(parse("perPage=9999").perPage).toBe(MAX_PER_PAGE);
  });

  it("computes offset from page and perPage", () => {
    expect(parse("page=3&perPage=10").offset).toBe(20);
  });

  it("ignores unknown sort and labType values", () => {
    expect(parse("sort=bogus").sort).toBe("recent");
    expect(parse("labType=bogus").labType).toBeNull();
    expect(parse("sort=last_opened").sort).toBe("last_opened");
    expect(parse("labType=code_studio").labType).toBe("code_studio");
  });

  it("treats favorites and deleted as strict booleans", () => {
    expect(parse("favorites=true").favoritesOnly).toBe(true);
    expect(parse("favorites=1").favoritesOnly).toBe(false);
    expect(parse("deleted=true").deleted).toBe(true);
  });
});

describe("isUuid", () => {
  it("accepts a v4 uuid and rejects path-injection attempts", () => {
    expect(isUuid("11111111-1111-4111-8111-111111111111")).toBe(true);
    for (const bad of ["", "abc", "../../etc", "1' or '1'='1", "11111111-1111-1111-1111-111111111111"]) {
      expect(isUuid(bad)).toBe(false);
    }
  });
});
