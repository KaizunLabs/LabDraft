import { PRACTICAL_LANGUAGES, type PracticalLanguage } from "./ai-types";

/**
 * Everything specific to the "Other" (custom language) option lives here —
 * one module to extend if the custom-language rules ever need to change,
 * instead of hunting through forms/hooks/API code for a scattered switch.
 */

export const CUSTOM_LANGUAGE_OPTION: PracticalLanguage = "Other";

export const MAX_CUSTOM_LANGUAGE_LENGTH = 50;

// Deliberately permissive: covers real-world language names verbatim
// ("C++", "C#", "F#", "Objective-C", "HTML/CSS") without a per-language
// allowlist, so any future language a user types just works.
const CUSTOM_LANGUAGE_PATTERN = /^[A-Za-z0-9+#./_\- ]+$/;

export function isCustomLanguageSelected(language: string): boolean {
  return language === CUSTOM_LANGUAGE_OPTION;
}

/** Resolves the select's value plus the free-text field into the single
 *  language string every downstream consumer (AI prompt, PDF/DOCX builders,
 *  file naming) actually uses — once resolved, "Other" no longer exists and
 *  nothing downstream needs to special-case it. */
export function resolveLanguage(language: string, customLanguage: string): string {
  return isCustomLanguageSelected(language) ? customLanguage.trim() : language;
}

/** Client-side field validation for the custom-language input — a no-op
 *  unless "Other" is the selected option. */
export function validateCustomLanguageName(
  language: string,
  customLanguage: string
): string | null {
  if (!isCustomLanguageSelected(language)) return null;
  const trimmed = customLanguage.trim();
  if (!trimmed) return "Please enter a programming language.";
  if (trimmed.length > MAX_CUSTOM_LANGUAGE_LENGTH) {
    return `Language name is too long (max ${MAX_CUSTOM_LANGUAGE_LENGTH} characters).`;
  }
  if (!CUSTOM_LANGUAGE_PATTERN.test(trimmed)) {
    return "Please enter a valid language name (letters, numbers, and + # . / - only).";
  }
  return null;
}

/** Server-side check for an already-resolved language string (never "Other"
 *  by the time it reaches the API — see resolveLanguage above). */
export function isValidLanguageName(value: string): boolean {
  return (
    value.length > 0 &&
    value.length <= MAX_CUSTOM_LANGUAGE_LENGTH &&
    CUSTOM_LANGUAGE_PATTERN.test(value)
  );
}

/** Inverse of resolveLanguage — given an already-resolved language string
 *  (e.g. restored from a saved draft), derives what the select + free-text
 *  field should show. A built-in match restores the matching option; anything
 *  else restores "Other" with that text preloaded. */
export function deriveLanguageSelection(effectiveLanguage: string): {
  language: PracticalLanguage;
  customLanguage: string;
} {
  const builtIn = (PRACTICAL_LANGUAGES as readonly string[]).find(
    (l) => l !== CUSTOM_LANGUAGE_OPTION && l === effectiveLanguage
  ) as PracticalLanguage | undefined;
  if (builtIn) return { language: builtIn, customLanguage: "" };
  return { language: CUSTOM_LANGUAGE_OPTION, customLanguage: effectiveLanguage };
}
