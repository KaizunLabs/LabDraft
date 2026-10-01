import type { PracticalLanguage } from "@/lib/ai-types";

/**
 * Language suggestions are intentionally separate from the subject catalog's
 * durable database shape. Only subjects whose language is unambiguous belong
 * here; broad subjects such as DSA or Operating Systems must leave the user's
 * choice alone.
 */
const SUBJECT_LANGUAGE_SUGGESTIONS: Readonly<Record<string, PracticalLanguage>> = {
  "C Programming": "C",
  "C++ Programming": "C++",
  "Java Programming": "Java",
  "Advanced Java Programming": "Java",
  "Python Programming": "Python",
  "Object-Oriented Programming with Python": "Python",
  "Database Management Systems": "SQL",
  "Arduino Programming": "C"
};

export function suggestedLanguageForSubject(subject: string): PracticalLanguage | null {
  return SUBJECT_LANGUAGE_SUGGESTIONS[subject.trim()] ?? null;
}
