/**
 * Reads the pre-selection query params produced by global search (and by the
 * homepage hero CTAs) back into concrete form state.
 *
 * The contract search relies on: a result's href must land the user on a form
 * that is *ready to generate*, never one where they re-pick what they already
 * typed. That means every param here resolves against the same lists the
 * selectors render from — an unknown or malformed value is dropped, never
 * passed through, so a hand-edited URL can only ever produce the normal
 * default flow rather than an invalid selection the form cannot submit.
 */
import { PRACTICAL_LANGUAGES, type PracticalLanguage } from "./ai-types";
import {
  GENERAL_CATEGORIES,
  getGeneralCategory,
  isKnownGeneralSubject,
  resolveGeneralCategoryId
} from "./general-practical";
import type { PracticalLabType } from "./lab-types";
import { isKnownTechnology } from "./technologies";
import { CODE_STUDIO_PARAMS, PRACTICAL_PARAMS, type PracticalEntryMode } from "./search-index";
import { CATALOG_SUBJECTS } from "./subjects/catalog";

/** Minimal shape shared by `URLSearchParams` and Next's
 *  `ReadonlyURLSearchParams`, so this module needs neither. */
export type ParamReader = { get(key: string): string | null };

export type GeneralSelection = { category: string; subject: string };

export type PracticalDeepLink = {
  labType: PracticalLabType | null;
  mode: PracticalEntryMode | null;
  /** Only a built-in language; "Other" and unknown values are dropped. */
  language: PracticalLanguage | null;
  programmingSubject: string | null;
  general: GeneralSelection | null;
};

function readMode(value: string | null): PracticalEntryMode | null {
  return value === "single" || value === "multiple" ? value : null;
}

function readLanguage(value: string | null): PracticalLanguage | null {
  if (!value) return null;
  const match = (PRACTICAL_LANGUAGES as readonly string[]).find((l) => l !== "Other" && l === value);
  return (match as PracticalLanguage | undefined) ?? null;
}

function readProgrammingSubject(value: string | null): string | null {
  if (!value) return null;
  return CATALOG_SUBJECTS.some((subject) => subject.labType === "programming" && subject.name === value)
    ? value
    : null;
}

/** Resolves category+subject, tolerating a subject supplied without its
 *  category (the first category that owns it wins). Returns null unless the
 *  pair is genuinely valid — a half-valid pair would leave the form in a
 *  state its own validation rejects. */
export function resolveGeneralSelection(
  categoryId: string | null,
  subject: string | null
): GeneralSelection | null {
  if (!subject) {
    // Category alone is still useful: it pre-selects the category and its
    // first subject, exactly like picking it from the selector would.
    //
    // Resolved rather than looked up directly, so a link saved against a
    // category id that predates the non-engineering split still lands on a
    // real discipline instead of silently degrading to the default flow.
    const resolvedId = resolveGeneralCategoryId(categoryId);
    const category = resolvedId ? getGeneralCategory(resolvedId) : undefined;
    return category ? { category: category.id, subject: category.subjects[0] } : null;
  }
  if (categoryId && isKnownGeneralSubject(categoryId, subject)) {
    return { category: categoryId, subject };
  }
  const owner = GENERAL_CATEGORIES.find((c) => c.subjects.includes(subject));
  return owner ? { category: owner.id, subject } : null;
}

export function readPracticalDeepLink(params: ParamReader): PracticalDeepLink {
  const typeParam = params.get(PRACTICAL_PARAMS.type);
  return {
    labType: typeParam === "general" ? "general" : typeParam === "programming" ? "programming" : null,
    mode: readMode(params.get(PRACTICAL_PARAMS.mode)),
    language: readLanguage(params.get(PRACTICAL_PARAMS.language)),
    programmingSubject: readProgrammingSubject(params.get(PRACTICAL_PARAMS.subject)),
    general: resolveGeneralSelection(
      params.get(PRACTICAL_PARAMS.category),
      params.get(PRACTICAL_PARAMS.subject)
    )
  };
}

export type CodeStudioDeepLink = {
  language: string | null;
  mode: "simulate" | "generate" | null;
};

export function readCodeStudioDeepLink(params: ParamReader): CodeStudioDeepLink {
  const language = params.get(CODE_STUDIO_PARAMS.language);
  const mode = params.get(CODE_STUDIO_PARAMS.mode);
  return {
    language: language && isKnownTechnology(language) ? language : null,
    mode: mode === "simulate" || mode === "generate" ? mode : null
  };
}
