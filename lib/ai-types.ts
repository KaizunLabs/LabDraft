export const PRACTICAL_LANGUAGES = [
  "Python",
  "C",
  "C++",
  "Java",
  "HTML/CSS",
  "SQL",
  "Other"
] as const;

export type PracticalLanguage = (typeof PRACTICAL_LANGUAGES)[number];

export type PracticalResult = {
  aim: string;
  theory: string;
  algorithm: string;
  code: string;
  expectedOutput: string;
  conclusion: string;
};

export function getLanguagePromptHint(language: PracticalLanguage): string {
  switch (language) {
    case "Python":
      return "Use Python syntax and idiomatic structure.";
    case "C":
      return "Use C syntax, include necessary headers, and keep it compilable.";
    case "C++":
      return "Use C++ syntax, include necessary headers, and keep it compilable.";
    case "Java":
      return "Use Java syntax with a single public class and compilable main method.";
    case "HTML/CSS":
      return "Use HTML and CSS. Provide complete HTML that can run as-is in a browser.";
    case "SQL":
      return "Use standard SQL (e.g., SQLite/PostgreSQL style). Provide complete statements.";
    case "Other":
      return "Infer a suitable generic approach and provide clear pseudocode or the closest language style.";
    default:
      return "Generate suitable code for the requested language.";
  }
}
