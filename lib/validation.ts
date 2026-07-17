import { PRACTICAL_LANGUAGES } from "@/lib/ai-types";
import { validateCustomLanguageName } from "@/lib/language";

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

export function validateLanguage(value: string): string | null {
  if (!(PRACTICAL_LANGUAGES as readonly string[]).includes(value)) {
    return "Please choose a valid programming language.";
  }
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
};

/** Field key -> error message, for every field currently invalid. Empty
 *  object means the form is ready to submit. */
export function validateSingleForm(fields: SingleFormFields): FieldErrors {
  const errors: FieldErrors = {};
  const subjectErr = validateSubject(fields.subject);
  if (subjectErr) errors.subject = subjectErr;
  const aimErr = validateAim(fields.aim);
  if (aimErr) errors.aim = aimErr;
  const languageErr = validateLanguage(fields.language);
  if (languageErr) errors.language = languageErr;
  const numberErr = validatePracticalNumber(fields.practicalNumber);
  if (numberErr) errors.practicalNumber = numberErr;
  const customLanguageErr = validateCustomLanguageName(fields.language, fields.customLanguage);
  if (customLanguageErr) errors.customLanguage = customLanguageErr;
  return errors;
}

export type BulkFormFields = {
  subject: string;
  language: string;
  customLanguage: string;
};

/** The subset of bulk-form validation that's identical across all three
 *  input methods (subject + language) — the per-method checks (paste text
 *  present, at least one row with an aim, etc.) stay in the bulk hook, since
 *  they depend on which input method is active. */
export function validateBulkForm(fields: BulkFormFields): FieldErrors {
  const errors: FieldErrors = {};
  const subjectErr = validateSubject(fields.subject);
  if (subjectErr) errors.subject = subjectErr;
  const languageErr = validateLanguage(fields.language);
  if (languageErr) errors.language = languageErr;
  const customLanguageErr = validateCustomLanguageName(fields.language, fields.customLanguage);
  if (customLanguageErr) errors.customLanguage = customLanguageErr;
  return errors;
}
