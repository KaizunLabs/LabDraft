/**
 * Single source of truth for every technology Code Studio can work with —
 * the language/stack selectors (client) and request validation (server,
 * see lib/api-security.ts) both read from this list. Adding support for a
 * new technology is exactly one line here; nothing else needs to change.
 *
 * "Terminal/Bash" and "Linux Commands" are the pre-existing entries kept
 * verbatim (not renamed to "Bash") because lib/piston.ts's sandbox map and
 * the AI guidance switch in app/api/code-studio/route.ts already key off
 * these exact strings — renaming them would silently drop real-sandbox
 * execution and tailored guidance for existing users.
 *
 * NOT the same list as PRACTICAL_LANGUAGES in lib/ai-types.ts, on purpose.
 * This one is the stack/Code Studio technology picker: entries are separately
 * selectable (hence HTML and CSS as two rows, not one "HTML/CSS"). Only a
 * subset has an optional real sandbox; the others use clearly labelled AI
 * output. There is no "Other" escape hatch here, while the practical form's
 * language picker keeps one. See that file's header for the full reasoning; the two
 * lists are kept in step by hand and are expected to stay different.
 */
export const TECHNOLOGIES = [
  "Python",
  "C",
  "C++",
  "C#",
  "Java",
  "JavaScript",
  "TypeScript",
  "HTML",
  "CSS",
  "SQL",
  "PHP",
  "Go",
  "Rust",
  "Kotlin",
  "Swift",
  "Dart",
  "R",
  "Ruby",
  "Lua",
  "Terminal/Bash",
  "PowerShell",
  "Linux Commands",
  "Kali Linux Commands",
  "React",
  "Next.js",
  "Node.js",
  "Express.js",
  "Flask",
  "Django",
  "Spring Boot",
  "MySQL",
  "PostgreSQL",
  "MongoDB",
  "SQLite",
  "Tailwind CSS",
  "Bootstrap"
] as const;

export type Technology = (typeof TECHNOLOGIES)[number];

/** Shared by Code Studio and the Lab Manual Generator — both offer the same
 *  "Single Technology" vs "Technology Stack" choice via this one type. */
export type GenerationMode = "single" | "stack";

export const MIN_STACK_SIZE = 2;
export const MAX_STACK_SIZE = 4;

/** How a Technology Stack selection is joined into the single "language"
 *  string the rest of the app (API request, AI prompt, VS Code chrome
 *  label) already understands — no server-side schema change needed for
 *  stacks, they're just a language string that happens to name several
 *  technologies. */
export const STACK_SEPARATOR = " + ";

export function joinStack(items: readonly string[]): string {
  return items.join(STACK_SEPARATOR);
}

/** True when a resolved `language` string names several technologies rather
 *  than one. The single check every stack-aware branch reads through. */
export function isStackLanguage(language: string): boolean {
  return language.includes(STACK_SEPARATOR);
}

/**
 * The individual technologies inside a resolved `language` string.
 *
 * Returns a single-element array for an ordinary language, so callers can
 * treat both uniformly. Order is the user's selection order, which is what
 * the per-technology code sections are rendered in.
 */
export function splitStack(language: string): string[] {
  return language
    .split(STACK_SEPARATOR)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function isKnownTechnology(name: string): boolean {
  return (TECHNOLOGIES as readonly string[]).includes(name);
}

/** Validates an already-resolved `language` string from a request body: a
 *  single known technology, or up to MAX_STACK_SIZE known technologies
 *  joined with STACK_SEPARATOR, no duplicates. */
export function isValidLanguageOrStack(value: string): boolean {
  const parts = value.split(STACK_SEPARATOR);
  if (parts.length < 1 || parts.length > MAX_STACK_SIZE) return false;
  if (new Set(parts).size !== parts.length) return false;
  return parts.every(isKnownTechnology);
}
