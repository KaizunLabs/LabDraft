/**
 * Single source of truth for the General Practical Lab (Phase 2): categories,
 * their subjects, and the per-subject section guidance fed to the AI. The
 * client selectors, client validation (lib/validation.ts) and server request
 * validation (lib/api-security.ts) all read from this file — adding a new
 * category or subject is a change here and nowhere else.
 */
import type { ScreenshotSpec } from "./ai-types";
import { CATALOG_SUBJECTS, SUBJECT_BRANCHES } from "./subjects/catalog";

// Which generator the user is in used to be declared here as `LabType`. It now
// lives in lib/lab-types.ts as `PracticalLabType`, alongside the wider
// `SavedLabType`, because the two were separate declarations sharing one name.

export type GeneralCategory = {
  id: string;
  label: string;
  subjects: readonly string[];
};

/**
 * DERIVED, not declared. The categories and subjects now come from the shared
 * catalog (lib/subjects/catalog.ts), which is generated from the seed in
 * migration 014 — so the database, the Engineering Lab picker and this list
 * cannot disagree about what a subject is or which discipline owns it.
 *
 * The shape is unchanged on purpose: `{ id, label, subjects }` is what the
 * selectors, lib/validation.ts, lib/api-security.ts, lib/deep-link.ts and
 * lib/search-index.ts all consume, and keeping it means this migration is a
 * change of CONTENT rather than a rewrite of nine call sites.
 *
 * What changed in that content: General is now non-engineering only. The old
 * "Computer Engineering" category and the engineering subjects that sat under
 * "Science & Engineering" (Electrical, Electronics, Mechanical, Civil,
 * Engineering Graphics, Material Science) have moved to the Engineering Lab
 * Manual catalog. Mathematics, Physics and Chemistry split out into their own
 * disciplines, and Pharmacy & Ayurveda and Design & Applied Arts are new.
 *
 * Stale category ids from before that move are handled by
 * `resolveGeneralCategoryId` below rather than by keeping dead entries here.
 */
export const GENERAL_CATEGORIES: readonly GeneralCategory[] = SUBJECT_BRANCHES.filter(
  (branch) => branch.labType === "general"
)
  .slice()
  .sort((a, b) => a.sortOrder - b.sortOrder)
  .map((branch) => ({
    id: branch.id,
    label: branch.label,
    subjects: CATALOG_SUBJECTS.filter(
      (s) => s.labType === "general" && s.branchId === branch.id
    ).map((s) => s.name)
  }));

export function getGeneralCategory(id: string): GeneralCategory | undefined {
  return GENERAL_CATEGORIES.find((c) => c.id === id);
}

/** True when `subject` is one of `categoryId`'s configured subjects. */
export function isKnownGeneralSubject(categoryId: string, subject: string): boolean {
  return getGeneralCategory(categoryId)?.subjects.includes(subject) ?? false;
}

/**
 * Category ids that existed before General became non-engineering only, and
 * the closest surviving discipline for each.
 *
 * These are not aliases in the "same thing, new name" sense — both categories
 * were SPLIT, so no single target is right for every subject that was in them.
 * The mapping is therefore a last resort, used only when there is no subject
 * to resolve against (a category-only deep link, or a restored bulk draft
 * whose subject has itself moved). When a subject IS available,
 * `resolveGeneralCategoryId` finds its real owner instead and ignores this
 * table entirely.
 *
 * "computer-engineering" has no honest general equivalent — every subject in
 * it moved to the Engineering Lab Manual. It maps to the first general
 * discipline purely so a stale link lands on a usable form rather than a
 * broken one; the user re-picks, which is the same thing they would do on any
 * unrecognised link.
 */
const LEGACY_GENERAL_CATEGORIES: Record<string, string> = {
  "science-engineering": "physics",
  "computer-engineering": "mathematics-statistics"
};

/**
 * The current category id for a possibly-stale one.
 *
 * Order matters: a subject, when supplied, is stronger evidence than the
 * category it was saved beside, because subjects moved between disciplines
 * while keeping their names. So "science-engineering" + "Chemistry" resolves
 * to `chemistry`, not to this table's `physics` default.
 *
 * Returns undefined when nothing can be resolved, so callers keep their
 * existing "drop it and fall back to the default flow" behaviour rather than
 * inventing a selection the user did not make.
 */
export function resolveGeneralCategoryId(
  categoryId: string | null | undefined,
  subject?: string | null
): string | undefined {
  if (subject) {
    const owner = GENERAL_CATEGORIES.find((c) => c.subjects.includes(subject));
    if (owner) return owner.id;
  }
  if (!categoryId) return undefined;
  if (getGeneralCategory(categoryId)) return categoryId;
  const mapped = LEGACY_GENERAL_CATEGORIES[categoryId];
  return mapped && getGeneralCategory(mapped) ? mapped : undefined;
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
  "Environmental Science": ["Aim", "Theory", "Materials Required", "Procedure", "Observations", "Result", "Conclusion", "Viva Questions"],
  Statistics: ["Aim", "Theory", "Formulae", "Procedure", "Calculations", "Result", "Viva Questions"],
  "Applied Physics": ["Aim", "Theory", "Apparatus", "Procedure", "Observations", "Calculations", "Result", "Precautions", "Viva Questions"],
  "Applied Chemistry": ["Aim", "Theory", "Apparatus", "Chemicals Required", "Procedure", "Observations", "Calculations", "Result", "Precautions", "Viva Questions"],

  // Removed with the non-engineering split: hints for Electrical/Electronics/
  // Mechanical/Civil Engineering, Engineering Graphics, Material Science and
  // the fourteen Computer Engineering subjects (AI, ML, DBMS, OS, CN, ...).
  // Those subjects now live in the Engineering Lab Manual catalog, and this
  // map has exactly one consumer — app/api/generate-general/route.ts — so an
  // entry for a subject General no longer offers is unreachable by
  // construction, not merely unused today.
  //
  // Worth knowing before restoring any of them: the Engineering Lab Manual
  // does not consume section hints at all. It generates the fixed
  // Aim/Theory/Algorithm/Code/Output shape. See the note in docs/BUGS.md and
  // the handover — a Strength of Materials experiment moving to that
  // generator is a product question, not something a hint map can fix.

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
