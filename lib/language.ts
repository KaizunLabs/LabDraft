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

export const CORE_PRACTICAL_LANGUAGES = [
  "Python",
  "C",
  "C++",
  "Java",
  "HTML/CSS",
  "SQL"
] as const;

export const POPULAR_LANGUAGES = [
  "JavaScript",
  "TypeScript",
  "C#",
  "PHP",
  "Go",
  "Rust",
  "Kotlin",
  "Swift",
  "Dart",
  "Bash / Shell",
  "Assembly",
  "R",
  "MATLAB"
] as const;

const CUSTOM_LANGUAGES_KEY = "labdraft_custom_languages";

export function getCustomLanguages(): string[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(CUSTOM_LANGUAGES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === "string" && Boolean(s.trim())) : [];
  } catch {
    return [];
  }
}

export function addCustomLanguage(name: string): void {
  if (typeof localStorage === "undefined") return;
  const trimmed = name.trim();
  if (!trimmed) return;
  const existing = getCustomLanguages();
  const lower = trimmed.toLowerCase();
  if (existing.some((l) => l.toLowerCase() === lower)) return;
  const updated = [trimmed, ...existing].slice(0, 20);
  try {
    localStorage.setItem(CUSTOM_LANGUAGES_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
}

export type LanguageOption = {
  name: string;
  displayLabel?: string;
  category: "Core Lab Languages" | "Popular Languages" | "My Custom Languages";
  description?: string;
  aliases?: string[];
};

const LANGUAGE_DETAILS: Record<string, { displayLabel?: string; description?: string; aliases?: string[] }> = {
  Python: { description: "Python 3.x", aliases: ["py", "python3"] },
  C: { description: "C99 / C11", aliases: ["c"] },
  "C++": { description: "C++17 / C++20", aliases: ["cpp", "cplusplus"] },
  Java: { description: "Java JDK 8 / 17 / 21", aliases: ["java"] },
  "HTML/CSS": { description: "HTML5 & CSS3 web markup", aliases: ["html", "css", "web", "htm", "stylesheet"] },
  SQL: { description: "Relational queries (MySQL, Postgres, SQLite)", aliases: ["sql", "mysql", "postgres", "sqlite", "database"] },
  JavaScript: { description: "Node.js & browser ES6+", aliases: ["js", "javascript", "ecmascript", "node"] },
  TypeScript: { description: "Typed JavaScript", aliases: ["ts", "typescript"] },
  "C#": { description: ".NET / C#", aliases: ["cs", "csharp", "dotnet"] },
  PHP: { description: "PHP 8.x backend", aliases: ["php"] },
  Go: { description: "Golang systems language", aliases: ["golang"] },
  Rust: { description: "Rust memory-safe systems language", aliases: ["rs"] },
  Kotlin: { description: "Kotlin JVM / Android", aliases: ["kt"] },
  Swift: { description: "Apple Swift", aliases: ["swift"] },
  Dart: { description: "Dart / Flutter", aliases: ["dart", "flutter"] },
  "Bash / Shell": {
    displayLabel: "Shell / Terminal",
    description: "Bash, PowerShell, CMD & Unix-like terminals",
    aliases: ["sh", "bash", "zsh", "shell", "terminal", "powershell", "cmd"]
  },
  Assembly: { description: "x86 / ARM / 8086", aliases: ["asm", "assembly"] },
  R: { description: "Statistical computing & data", aliases: ["r"] },
  MATLAB: { description: "Matrix computing & simulation", aliases: ["matlab", "matrix"] }
};

export function searchLanguages(query: string): LanguageOption[] {
  const trimmed = query.trim().toLowerCase();
  const userCustoms = getCustomLanguages();

  const allOptions: LanguageOption[] = [
    ...CORE_PRACTICAL_LANGUAGES.map((name) => {
      const meta = LANGUAGE_DETAILS[name] || {};
      return {
        name,
        displayLabel: meta.displayLabel,
        category: "Core Lab Languages" as const,
        description: meta.description,
        aliases: meta.aliases || []
      };
    }),
    ...POPULAR_LANGUAGES.map((name) => {
      const meta = LANGUAGE_DETAILS[name] || {};
      return {
        name,
        displayLabel: meta.displayLabel,
        category: "Popular Languages" as const,
        description: meta.description,
        aliases: meta.aliases || []
      };
    }),
    ...userCustoms
      .filter(
        (name) =>
          !(CORE_PRACTICAL_LANGUAGES as readonly string[]).includes(name) &&
          !(POPULAR_LANGUAGES as readonly string[]).includes(name)
      )
      .map((name) => ({
        name,
        category: "My Custom Languages" as const,
        description: "Custom language",
        aliases: []
      }))
  ];

  if (!trimmed) return allOptions;

  return allOptions.filter((opt) => {
    const nameLower = opt.name.toLowerCase();
    const displayLower = (opt.displayLabel || "").toLowerCase();
    if (nameLower.includes(trimmed) || displayLower.includes(trimmed)) return true;
    if (opt.aliases?.some((alias) => alias.toLowerCase().includes(trimmed) || trimmed.includes(alias.toLowerCase()))) {
      return true;
    }
    return false;
  });
}

export function isExactLanguageMatch(options: LanguageOption[], query: string): boolean {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return true;
  return options.some((opt) => opt.name.toLowerCase() === trimmed);
}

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

