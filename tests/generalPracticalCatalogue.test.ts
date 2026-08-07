import { describe, expect, it } from "vitest";
import {
  DEFAULT_SECTION_HINT,
  GENERAL_CATEGORIES,
  getGeneralCategory,
  getSectionHint,
  isKnownGeneralSubject,
  resolveGeneralCategoryId,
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

  it("keeps every non-engineering subject the old catalogue offered", () => {
    // The categories were split, but no SUBJECT a student could already pick
    // may vanish: its name is what saved practicals, deep links and in-flight
    // bulk drafts were stored against. The ids moved; these names must not.
    for (const kept of [
      "Mathematics",
      "Physics",
      "Chemistry",
      "Applied Physics",
      "Applied Chemistry",
      "Statistics",
      "Environmental Science",
      "Food Science",
      "Food Technology",
      "Nutrition & Dietetics",
      "Pharmacology",
      "Biomedical Instrumentation"
    ]) {
      expect(allSubjects, `${kept} was dropped`).toContain(kept);
    }
  });

  it("resolves the retired category ids rather than stranding them", () => {
    // A subject is stronger evidence than the category it was saved beside.
    expect(resolveGeneralCategoryId("science-engineering", "Chemistry")).toBe("chemistry");
    expect(resolveGeneralCategoryId("science-engineering", "Mathematics")).toBe(
      "mathematics-statistics"
    );
    // Category alone still lands somewhere usable.
    expect(getGeneralCategory(resolveGeneralCategoryId("science-engineering")!)).toBeDefined();
    expect(getGeneralCategory(resolveGeneralCategoryId("computer-engineering")!)).toBeDefined();
    // A genuinely unknown id still resolves to nothing, so callers keep their
    // existing "drop it" fallback.
    expect(resolveGeneralCategoryId("not-a-category")).toBeUndefined();
    expect(resolveGeneralCategoryId(null)).toBeUndefined();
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
    // Pharmacology moved out of the combined health category into its own
    // Pharmacy & Ayurveda discipline when General was re-cut.
    expect(isKnownGeneralSubject("pharmacy-ayurveda", "Pharmacology")).toBe(true);
    expect(isKnownGeneralSubject("health-sciences", "Pathology")).toBe(true);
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
