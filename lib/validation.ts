import { MAX_INSTRUCTIONS_LENGTH, PRACTICAL_LANGUAGES } from "@/lib/ai-types";
import {
  getGeneralCategory,
  isKnownGeneralSubject,
  MAX_GENERAL_AIM_LENGTH,
  MAX_GENERAL_INSTRUCTIONS_LENGTH,
  MAX_GENERAL_TITLE_LENGTH
} from "@/lib/general-practical";
import { validateCustomLanguageName } from "@/lib/language";
import { isKnownTechnology, MAX_STACK_SIZE, MIN_STACK_SIZE, type GenerationMode } from "@/lib/technologies";

/**
 * Client-side field validation, shared by the single and bulk practical
 * forms. Bounds mirror the server's own validateGenerateInput exactly
 * (lib/api-security.ts) so a client-accepted submission is never rejected by
 * the server for a reason the user wasn't already told about — this is a
 * pre-flight UX layer, not a replacement for server-side validation.
 */

export type FieldErrors = Record<string, string>;

export function validateSubject(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return "Subject name is required.";
  if (trimmed.length > 100) return "Subject name is too long (max 100 characters).";
  return null;
}

export function validateAim(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return "Aim is required.";
  if (trimmed.length > 500) return "Aim is too long (max 500 characters).";
  return null;
}

/** Shared bound for the optional "additional instructions for the AI" field,
 *  offered on every generation form (Programming Lab, Code Studio — General
 *  Practical validates its own copy against MAX_GENERAL_INSTRUCTIONS_LENGTH). */
export function validateInstructions(value: string): string | null {
  if (value.trim().length > MAX_INSTRUCTIONS_LENGTH) {
    return `Additional instructions are too long (max ${MAX_INSTRUCTIONS_LENGTH} characters).`;
  }
  return null;
}

export function validateLanguage(value: string): string | null {
  if (!(PRACTICAL_LANGUAGES as readonly string[]).includes(value)) {
    return "Please choose a valid programming language.";
  }
  return null;
}

/** Mirrors isValidLanguageOrStack's rules (lib/technologies.ts) as
 *  field-level feedback: size bounds, no duplicates, every entry known. */
export function validateStack(stack: string[]): string | null {
  if (stack.length < MIN_STACK_SIZE) return `Select at least ${MIN_STACK_SIZE} technologies.`;
  if (stack.length > MAX_STACK_SIZE) return `Select at most ${MAX_STACK_SIZE} technologies.`;
  if (new Set(stack).size !== stack.length) return "Duplicate technology selected.";
  if (!stack.every(isKnownTechnology)) return "Please choose valid technologies.";
  return null;
}

export function validatePracticalNumber(value: number): string | null {
  if (!Number.isFinite(value)) return "Practical number is required.";
  if (!Number.isInteger(value)) return "Practical number must be a whole number.";
  if (value < 1) return "Practical number must be at least 1.";
  if (value > 100) return "Practical number is too large (max 100).";
  return null;
}

export type SingleFormFields = {
  subject: string;
  aim: string;
  language: string;
  practicalNumber: number;
  customLanguage: string;
  /** Defaults to "single" so existing callers (bulk form) that don't pass
   *  this keep validating the language select exactly as before. */
  generationMode?: GenerationMode;
  stack?: string[];
  instructions?: string;
};

/** Field key -> error message, for every field currently invalid. Empty
 *  object means the form is ready to submit. */
export function validateSingleForm(fields: SingleFormFields): FieldErrors {
  const errors: FieldErrors = {};
  const subjectErr = validateSubject(fields.subject);
  if (subjectErr) errors.subject = subjectErr;
  const aimErr = validateAim(fields.aim);
  if (aimErr) errors.aim = aimErr;
  const numberErr = validatePracticalNumber(fields.practicalNumber);
  if (numberErr) errors.practicalNumber = numberErr;

  if (fields.generationMode === "stack") {
    const stackErr = validateStack(fields.stack ?? []);
    if (stackErr) errors.stack = stackErr;
  } else {
    const languageErr = validateLanguage(fields.language);
    if (languageErr) errors.language = languageErr;
    const customLanguageErr = validateCustomLanguageName(fields.language, fields.customLanguage);
    if (customLanguageErr) errors.customLanguage = customLanguageErr;
  }
  const instructionsErr = validateInstructions(fields.instructions ?? "");
  if (instructionsErr) errors.instructions = instructionsErr;
  return errors;
}

export type GeneralFormFields = {
  category: string;
  subject: string;
  practicalNumber: number;
  title: string;
  aim: string;
  instructions: string;
};

/** Mirrors the server's validateGeneralGenerateInput (lib/api-security.ts)
 *  exactly, same contract as validateSingleForm above: pre-flight UX layer,
 *  not a replacement for server-side validation. */
export function validateGeneralForm(fields: GeneralFormFields): FieldErrors {
  const errors: FieldErrors = {};
  if (!getGeneralCategory(fields.category)) {
    errors.category = "Please choose a valid category.";
  } else if (!isKnownGeneralSubject(fields.category, fields.subject)) {
    errors.subject = "Please choose a valid subject.";
  }

  const numberErr = validatePracticalNumber(fields.practicalNumber);
  if (numberErr) errors.practicalNumber = numberErr;

  const title = fields.title.trim();
  if (!title) errors.title = "Practical title is required.";
  else if (title.length > MAX_GENERAL_TITLE_LENGTH) {
    errors.title = `Practical title is too long (max ${MAX_GENERAL_TITLE_LENGTH} characters).`;
  }

  if (fields.aim.trim().length > MAX_GENERAL_AIM_LENGTH) {
    errors.aim = `Aim is too long (max ${MAX_GENERAL_AIM_LENGTH} characters).`;
  }
  if (fields.instructions.trim().length > MAX_GENERAL_INSTRUCTIONS_LENGTH) {
    errors.instructions = `Additional instructions are too long (max ${MAX_GENERAL_INSTRUCTIONS_LENGTH} characters).`;
  }
  return errors;
}

export type BulkGeneralFormFields = {
  category: string;
  subject: string;
  instructions?: string;
};

/** The subset of General bulk-form validation that's identical across all
 *  three input methods (category + subject) — mirrors validateBulkForm's
 *  role for the Programming bulk form. Per-method checks (paste text
 *  present, at least one row with a title, etc.) stay in the bulk hook. */
export function validateBulkGeneralForm(fields: BulkGeneralFormFields): FieldErrors {
  const errors: FieldErrors = {};
  if (!getGeneralCategory(fields.category)) {
    errors.category = "Please choose a valid category.";
  } else if (!isKnownGeneralSubject(fields.category, fields.subject)) {
    errors.subject = "Please choose a valid subject.";
  }
  if (fields.instructions !== undefined && fields.instructions.trim().length > MAX_GENERAL_INSTRUCTIONS_LENGTH) {
    errors.instructions = `Additional instructions are too long (max ${MAX_GENERAL_INSTRUCTIONS_LENGTH} characters).`;
  }
  return errors;
}

export type BulkFormFields = {
  subject: string;
  language: string;
  customLanguage: string;
  /** Defaults to "single" so existing callers keep validating the language
   *  select exactly as before — same contract as SingleFormFields. */
  generationMode?: GenerationMode;
  stack?: string[];
  instructions?: string;
};

/** The subset of bulk-form validation that's identical across all three
 *  input methods (subject + language) — the per-method checks (paste text
 *  present, at least one row with an aim, etc.) stay in the bulk hook, since
 *  they depend on which input method is active. */
export function validateBulkForm(fields: BulkFormFields): FieldErrors {
  const errors: FieldErrors = {};
  const subjectErr = validateSubject(fields.subject);
  if (subjectErr) errors.subject = subjectErr;

  if (fields.generationMode === "stack") {
    const stackErr = validateStack(fields.stack ?? []);
    if (stackErr) errors.stack = stackErr;
  } else {
    const languageErr = validateLanguage(fields.language);
    if (languageErr) errors.language = languageErr;
    const customLanguageErr = validateCustomLanguageName(fields.language, fields.customLanguage);
    if (customLanguageErr) errors.customLanguage = customLanguageErr;
  }
  const instructionsErr = validateInstructions(fields.instructions ?? "");
  if (instructionsErr) errors.instructions = instructionsErr;
  return errors;
}
