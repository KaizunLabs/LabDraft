/**
 * Single source of truth for the General Practical Lab (Phase 2): categories,
 * their subjects, and the per-subject section guidance fed to the AI. The
 * client selectors, client validation (lib/validation.ts) and server request
 * validation (lib/api-security.ts) all read from this file — adding a new
 * category or subject is a change here and nowhere else.
 */
import type { ScreenshotSpec } from "./ai-types";

/** Which generator the user is in. "programming" is the pre-existing Lab
 *  Manual Generator, kept exactly as it was; "general" is the Phase 2
 *  non-programming practical generator. */
export type LabType = "programming" | "general";

export type GeneralCategory = {
  id: string;
  label: string;
  subjects: readonly string[];
};

export const GENERAL_CATEGORIES: readonly GeneralCategory[] = [
  {
    id: "science-engineering",
    label: "Science & Engineering",
    subjects: [
      "Mathematics",
      "Physics",
      "Chemistry",
      "Electrical Engineering",
      "Electronics",
      "Mechanical Engineering",
      "Civil Engineering",
      "Environmental Science",
      "Engineering Graphics",
      "Statistics"
    ]
  },
  {
    id: "computer-engineering",
    label: "Computer Engineering",
    subjects: [
      "Artificial Intelligence",
      "Machine Learning",
      "Deep Learning",
      "Data Science",
      "Operating Systems",
      "Computer Networks",
      "Database Management Systems",
      "Software Engineering",
      "Compiler Design",
      "Linux",
      "Cloud Computing",
      "Blockchain",
      "IoT",
      "Web Technologies"
    ]
  }
] as const;

export function getGeneralCategory(id: string): GeneralCategory | undefined {
  return GENERAL_CATEGORIES.find((c) => c.id === id);
}

/** True when `subject` is one of `categoryId`'s configured subjects. */
export function isKnownGeneralSubject(categoryId: string, subject: string): boolean {
  return getGeneralCategory(categoryId)?.subjects.includes(subject) ?? false;
}

/**
 * Typical section lists per subject, injected into the AI prompt as guidance
 * — NOT a fixed template. The model is told to adapt (add/drop sections) to
 * the specific experiment, so a subject missing from this map simply falls
 * back to its category default below and still generates sensibly.
 */
export const SUBJECT_SECTION_HINTS: Record<string, readonly string[]> = {
  Mathematics: ["Aim", "Theory", "Formulae", "Procedure", "Calculations", "Result", "Viva Questions"],
  Physics: ["Aim", "Theory", "Apparatus", "Procedure", "Observations", "Result", "Precautions", "Viva Questions"],
  Chemistry: ["Aim", "Theory", "Apparatus", "Chemicals Required", "Procedure", "Observations", "Result", "Precautions", "Viva Questions"],
  "Electrical Engineering": ["Aim", "Theory", "Apparatus", "Circuit Diagram Description", "Procedure", "Observations", "Calculations", "Result", "Precautions", "Viva Questions"],
  Electronics: ["Aim", "Theory", "Components Required", "Circuit Diagram Description", "Procedure", "Observations", "Result", "Precautions", "Viva Questions"],
  "Mechanical Engineering": ["Aim", "Theory", "Apparatus", "Procedure", "Observations", "Calculations", "Result", "Precautions", "Viva Questions"],
  "Civil Engineering": ["Aim", "Theory", "Apparatus", "Procedure", "Observations", "Calculations", "Result", "Precautions", "Viva Questions"],
  "Environmental Science": ["Aim", "Theory", "Materials Required", "Procedure", "Observations", "Result", "Conclusion", "Viva Questions"],
  "Engineering Graphics": ["Aim", "Theory", "Instruments Required", "Construction Steps", "Result", "Viva Questions"],
  Statistics: ["Aim", "Theory", "Formulae", "Procedure", "Calculations", "Result", "Viva Questions"],
  "Artificial Intelligence": ["Aim", "Theory", "Algorithm", "Procedure", "Model Explanation", "Observations", "Result", "Conclusion", "Viva Questions"],
  "Machine Learning": ["Aim", "Theory", "Algorithm", "Procedure", "Model Explanation", "Observations", "Result", "Conclusion", "Viva Questions"],
  "Deep Learning": ["Aim", "Theory", "Model Architecture", "Algorithm", "Procedure", "Observations", "Result", "Conclusion", "Viva Questions"],
  "Data Science": ["Aim", "Theory", "Dataset Description", "Procedure", "Analysis", "Observations", "Result", "Conclusion", "Viva Questions"],
  "Operating Systems": ["Aim", "Theory", "Algorithm", "Steps", "Observations", "Result", "Viva Questions"],
  "Computer Networks": ["Aim", "Theory", "Apparatus/Tools", "Procedure", "Observations", "Result", "Viva Questions"],
  "Database Management Systems": ["Aim", "Theory", "Schema Description", "Steps", "Queries Explanation", "Result", "Viva Questions"],
  "Software Engineering": ["Aim", "Theory", "Methodology", "Steps", "Diagrams Description", "Result", "Conclusion", "Viva Questions"],
  "Compiler Design": ["Aim", "Theory", "Algorithm", "Steps", "Observations", "Result", "Viva Questions"],
  Linux: ["Aim", "Theory", "Commands Used", "Steps", "Observations", "Result", "Viva Questions"],
  "Cloud Computing": ["Aim", "Theory", "Tools/Platform", "Steps", "Observations", "Result", "Conclusion", "Viva Questions"],
  Blockchain: ["Aim", "Theory", "Tools/Platform", "Steps", "Observations", "Result", "Conclusion", "Viva Questions"],
  IoT: ["Aim", "Theory", "Components Required", "Circuit/Setup Description", "Procedure", "Observations", "Result", "Viva Questions"],
  "Web Technologies": ["Aim", "Theory", "Tools Used", "Steps", "Observations", "Result", "Conclusion", "Viva Questions"]
};

/** Fallback guidance for subjects added to a category without a matching
 *  SUBJECT_SECTION_HINTS entry — the generator still works, just with the
 *  category-generic list. */
export const DEFAULT_SECTION_HINT: readonly string[] = [
  "Aim",
  "Theory",
  "Procedure",
  "Observations",
  "Result",
  "Viva Questions"
];

export function getSectionHint(subject: string): readonly string[] {
  return SUBJECT_SECTION_HINTS[subject] ?? DEFAULT_SECTION_HINT;
}

/** One generated section of a general practical. Unlike the programming
 *  PracticalResult's fixed fields, general practicals carry an ordered,
 *  AI-chosen list of sections — the screen, PDF, and DOCX renderers all just
 *  render whatever is present, in order. */
export type GeneralPracticalSection = {
  title: string;
  content: string;
  /** An optional generated figure for this section — an observation table or
   *  a labelled diagram. The model decides which sections warrant one (most
   *  carry none), so the figure travels with its section rather than in a
   *  separate anchored list the way programming practicals do. */
  figure?: GeneralPracticalFigure;
};

export type GeneralPracticalFigure = {
  caption: string;
  spec: ScreenshotSpec;
};

export type GeneralPracticalResult = {
  sections: GeneralPracticalSection[];
};

/** Bounds shared by the response parser (server) and any future editors —
 *  a real practical write-up always lands well inside these. */
export const MIN_GENERAL_SECTIONS = 2;
export const MAX_GENERAL_SECTIONS = 12;
export const MAX_GENERAL_SECTION_TITLE = 80;
/** Upper bound on generated figures across a whole general practical, so a
 *  permissive prompt can't turn a write-up into a picture book. */
export const MAX_GENERAL_FIGURES = 3;

/** Input-field caps, mirrored by client validation (lib/validation.ts) and
 *  server validation (lib/api-security.ts). */
export const MAX_GENERAL_TITLE_LENGTH = 200;
export const MAX_GENERAL_AIM_LENGTH = 500;
export const MAX_GENERAL_INSTRUCTIONS_LENGTH = 1000;
