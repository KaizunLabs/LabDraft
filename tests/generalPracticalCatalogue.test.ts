import { describe, expect, it } from "vitest";
import {
  DEFAULT_SECTION_HINT,
  GENERAL_CATEGORIES,
  getGeneralCategory,
  getSectionHint,
  isKnownGeneralSubject,
  SUBJECT_SECTION_HINTS
} from "@/lib/general-practical";

/**
 * Invariants for the expanded General Practical catalogue. These are the
 * assumptions the selectors, the client validation, the server validation
 * (lib/api-security.ts) and global search all rely on — a subject that
 * violates any of them would render but fail to generate.
 */

const allSubjects = GENERAL_CATEGORIES.flatMap((c) => c.subjects);

describe("catalogue integrity", () => {
  it("has unique category ids and labels", () => {
    const ids = GENERAL_CATEGORIES.map((c) => c.id);
    const labels = GENERAL_CATEGORIES.map((c) => c.label);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("never lists the same subject twice, within or across categories", () => {
    expect(new Set(allSubjects).size).toBe(allSubjects.length);
  });

  it("gives every category at least one subject, so its first is always selectable", () => {
    for (const category of GENERAL_CATEGORIES) {
      expect(category.subjects.length).toBeGreaterThan(0);
      expect(isKnownGeneralSubject(category.id, category.subjects[0])).toBe(true);
    }
  });

  it("keeps the pre-existing categories and their subjects", () => {
    // The two original categories must survive expansion: their ids are what
    // any in-flight bulk draft (localStorage) was saved against.
    expect(getGeneralCategory("science-engineering")?.subjects).toEqual(
      expect.arrayContaining(["Mathematics", "Physics", "Chemistry", "Statistics"])
    );
    expect(getGeneralCategory("computer-engineering")?.subjects).toEqual(
      expect.arrayContaining(["Machine Learning", "Operating Systems", "Linux"])
    );
  });
});

describe("expanded coverage", () => {
  const expected = [
    "Biology",
    "Botany",
    "Zoology",
    "Microbiology",
    "Biotechnology",
    "Environmental Science",
    "Human Anatomy",
    "Plant Physiology",
    "Ecology",
    "Biochemistry",
    "Food Science",
    "Agricultural Science",
    "Geology"
  ];

  it.each(expected)("offers %s", (subject) => {
    expect(allSubjects).toContain(subject);
  });

  it("groups life-science subjects under a life-sciences category", () => {
    expect(isKnownGeneralSubject("life-sciences", "Microbiology")).toBe(true);
    expect(isKnownGeneralSubject("earth-applied-sciences", "Geology")).toBe(true);
    expect(isKnownGeneralSubject("health-sciences", "Pharmacology")).toBe(true);
  });
});

describe("section hints", () => {
  it("gives every subject a usable section list", () => {
    for (const subject of allSubjects) {
      const hint = getSectionHint(subject);
      expect(hint.length).toBeGreaterThan(2);
      expect(hint[0]).toBe("Aim");
      expect(new Set(hint).size).toBe(hint.length);
    }
  });

  it("hints only subjects that actually exist", () => {
    for (const subject of Object.keys(SUBJECT_SECTION_HINTS)) {
      expect(allSubjects).toContain(subject);
    }
  });

  it("still falls back for an unhinted subject", () => {
    expect(getSectionHint("Some Future Subject")).toEqual(DEFAULT_SECTION_HINT);
  });
});
