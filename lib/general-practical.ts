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
      "Applied Physics",
      "Applied Chemistry",
      "Electrical Engineering",
      "Electronics",
      "Mechanical Engineering",
      "Civil Engineering",
      "Environmental Science",
      "Engineering Graphics",
      "Material Science",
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
  },
  {
    id: "life-sciences",
    label: "Life Sciences",
    subjects: [
      "Biology",
      "Botany",
      "Zoology",
      "Microbiology",
      "Biotechnology",
      "Biochemistry",
      "Genetics",
      "Molecular Biology",
      "Human Anatomy",
      "Human Physiology",
      "Plant Physiology",
      "Ecology",
      "Immunology",
      "Bioinformatics"
    ]
  },
  {
    id: "earth-applied-sciences",
    label: "Earth & Applied Sciences",
    subjects: [
      "Geology",
      "Geography",
      "Soil Science",
      "Agricultural Science",
      "Horticulture",
      "Food Science",
      "Food Technology",
      "Nutrition & Dietetics",
      "Dairy Science",
      "Fisheries Science",
      "Forestry",
      "Meteorology"
    ]
  },
  {
    id: "health-sciences",
    label: "Health & Pharmaceutical Sciences",
    subjects: [
      "Pharmacology",
      "Pharmaceutics",
      "Pharmaceutical Chemistry",
      "Pharmacognosy",
      "Pathology",
      "Medical Laboratory Technology",
      "Nursing",
      "Biomedical Instrumentation",
      "Public Health"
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
  "Web Technologies": ["Aim", "Theory", "Tools Used", "Steps", "Observations", "Result", "Conclusion", "Viva Questions"],
  "Applied Physics": ["Aim", "Theory", "Apparatus", "Procedure", "Observations", "Calculations", "Result", "Precautions", "Viva Questions"],
  "Applied Chemistry": ["Aim", "Theory", "Apparatus", "Chemicals Required", "Procedure", "Observations", "Calculations", "Result", "Precautions", "Viva Questions"],
  "Material Science": ["Aim", "Theory", "Apparatus", "Specimen Description", "Procedure", "Observations", "Calculations", "Result", "Precautions", "Viva Questions"],

  // Life sciences: a wet-lab write-up leads with materials and a stained/
  // mounted observation rather than a calculation, so these lists put
  // "Materials Required" and "Observations" where the engineering subjects
  // put "Apparatus" and "Calculations".
  Biology: ["Aim", "Theory", "Materials Required", "Procedure", "Observations", "Diagram Description", "Result", "Precautions", "Viva Questions"],
  Botany: ["Aim", "Theory", "Materials Required", "Procedure", "Observations", "Diagram Description", "Result", "Precautions", "Viva Questions"],
  Zoology: ["Aim", "Theory", "Materials Required", "Procedure", "Observations", "Diagram Description", "Result", "Precautions", "Viva Questions"],
  Microbiology: ["Aim", "Theory", "Materials Required", "Media/Reagents", "Procedure", "Observations", "Result", "Precautions", "Viva Questions"],
  Biotechnology: ["Aim", "Theory", "Materials Required", "Reagents", "Procedure", "Observations", "Result", "Precautions", "Viva Questions"],
  Biochemistry: ["Aim", "Theory", "Materials Required", "Reagents", "Principle", "Procedure", "Observations", "Calculations", "Result", "Viva Questions"],
  Genetics: ["Aim", "Theory", "Materials Required", "Procedure", "Observations", "Calculations", "Result", "Viva Questions"],
  "Molecular Biology": ["Aim", "Theory", "Materials Required", "Reagents", "Procedure", "Observations", "Result", "Precautions", "Viva Questions"],
  "Human Anatomy": ["Aim", "Theory", "Materials Required", "Procedure", "Observations", "Diagram Description", "Result", "Viva Questions"],
  "Human Physiology": ["Aim", "Theory", "Apparatus", "Procedure", "Observations", "Calculations", "Result", "Precautions", "Viva Questions"],
  "Plant Physiology": ["Aim", "Theory", "Materials Required", "Procedure", "Observations", "Result", "Precautions", "Viva Questions"],
  Ecology: ["Aim", "Theory", "Materials Required", "Study Area", "Procedure", "Observations", "Calculations", "Result", "Conclusion", "Viva Questions"],
  Immunology: ["Aim", "Theory", "Materials Required", "Reagents", "Principle", "Procedure", "Observations", "Result", "Precautions", "Viva Questions"],
  Bioinformatics: ["Aim", "Theory", "Tools/Databases Used", "Procedure", "Observations", "Result", "Conclusion", "Viva Questions"],

  Geology: ["Aim", "Theory", "Materials Required", "Procedure", "Observations", "Diagram Description", "Result", "Viva Questions"],
  Geography: ["Aim", "Theory", "Materials Required", "Procedure", "Observations", "Calculations", "Result", "Conclusion", "Viva Questions"],
  "Soil Science": ["Aim", "Theory", "Apparatus", "Reagents", "Procedure", "Observations", "Calculations", "Result", "Precautions", "Viva Questions"],
  "Agricultural Science": ["Aim", "Theory", "Materials Required", "Procedure", "Observations", "Calculations", "Result", "Conclusion", "Viva Questions"],
  Horticulture: ["Aim", "Theory", "Materials Required", "Procedure", "Observations", "Result", "Precautions", "Viva Questions"],
  "Food Science": ["Aim", "Theory", "Materials Required", "Reagents", "Procedure", "Observations", "Calculations", "Result", "Precautions", "Viva Questions"],
  "Food Technology": ["Aim", "Theory", "Materials Required", "Equipment", "Procedure", "Observations", "Result", "Precautions", "Viva Questions"],
  "Nutrition & Dietetics": ["Aim", "Theory", "Materials Required", "Procedure", "Observations", "Calculations", "Result", "Conclusion", "Viva Questions"],
  "Dairy Science": ["Aim", "Theory", "Apparatus", "Reagents", "Procedure", "Observations", "Calculations", "Result", "Precautions", "Viva Questions"],
  "Fisheries Science": ["Aim", "Theory", "Materials Required", "Procedure", "Observations", "Result", "Conclusion", "Viva Questions"],
  Forestry: ["Aim", "Theory", "Materials Required", "Study Area", "Procedure", "Observations", "Calculations", "Result", "Conclusion", "Viva Questions"],
  Meteorology: ["Aim", "Theory", "Apparatus", "Procedure", "Observations", "Calculations", "Result", "Conclusion", "Viva Questions"],

  Pharmacology: ["Aim", "Theory", "Materials Required", "Drugs/Reagents", "Procedure", "Observations", "Result", "Precautions", "Viva Questions"],
  Pharmaceutics: ["Aim", "Theory", "Materials Required", "Formula", "Procedure", "Observations", "Calculations", "Result", "Precautions", "Viva Questions"],
  "Pharmaceutical Chemistry": ["Aim", "Theory", "Apparatus", "Chemicals Required", "Procedure", "Observations", "Calculations", "Result", "Precautions", "Viva Questions"],
  Pharmacognosy: ["Aim", "Theory", "Materials Required", "Procedure", "Observations", "Diagram Description", "Result", "Viva Questions"],
  Pathology: ["Aim", "Theory", "Materials Required", "Reagents", "Procedure", "Observations", "Result", "Precautions", "Viva Questions"],
  "Medical Laboratory Technology": ["Aim", "Theory", "Apparatus", "Reagents", "Principle", "Procedure", "Observations", "Calculations", "Result", "Precautions", "Viva Questions"],
  Nursing: ["Aim", "Theory", "Articles Required", "Procedure", "Observations", "Result", "Precautions", "Viva Questions"],
  "Biomedical Instrumentation": ["Aim", "Theory", "Apparatus", "Block Diagram Description", "Procedure", "Observations", "Result", "Precautions", "Viva Questions"],
  "Public Health": ["Aim", "Theory", "Materials Required", "Study Design", "Procedure", "Observations", "Calculations", "Result", "Conclusion", "Viva Questions"]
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
