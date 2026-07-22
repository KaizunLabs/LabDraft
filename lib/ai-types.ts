import { STACK_SEPARATOR } from "./technologies";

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

/** Where the generated practical is meant to be run/demonstrated. Controls
 *  both the AI prompt (real terminal transcript vs. plain program output)
 *  and the Output rendering (dark terminal block vs. light code shading) —
 *  see getLanguagePromptHint's sibling resolveEffectiveEnvironment below.
 *  "auto" (the default sent by every existing caller) infers from the
 *  language string, so nothing that predates this field changes behavior. */
export const PRACTICAL_ENVIRONMENTS = ["auto", "ide", "linux", "kali"] as const;
export type PracticalEnvironment = (typeof PRACTICAL_ENVIRONMENTS)[number];

export const ENVIRONMENT_LABELS: Record<PracticalEnvironment, string> = {
  auto: "Auto-detect",
  ide: "IDE / Editor (VS Code, etc.)",
  linux: "Terminal / Shell (Linux)",
  kali: "Terminal / Shell (Kali Linux)"
};

/** Resolves "auto" against the language/subject text so the caller never has
 *  to special-case it — an explicit ide/linux/kali selection always wins.
 *  Keyword-based on purpose: this only decides prompt style and rendering,
 *  never validity, so a wrong guess is a cosmetic miss, not a broken request. */
export function resolveEffectiveEnvironment(
  environment: PracticalEnvironment,
  language: string,
  subject?: string
): "ide" | "linux" | "kali" {
  if (environment === "ide" || environment === "linux" || environment === "kali") return environment;
  const haystack = `${language} ${subject ?? ""}`.toLowerCase();
  if (/\bkali\b/.test(haystack)) return "kali";
  if (/\b(linux|bash|shell|unix|ubuntu|debian)\b/.test(haystack)) return "linux";
  return "ide";
}

/** True for the two environments that render as a real terminal transcript
 *  (steps[]) instead of a single Code + Output pair. */
export function isTerminalEnvironment(environment: "ide" | "linux" | "kali"): boolean {
  return environment === "linux" || environment === "kali";
}

/** One "run command -> observe result" step in a terminal-environment
 *  practical's Output section. Additive to PracticalResult — ide/auto-as-ide
 *  practicals never populate this and keep using `expectedOutput` exactly as
 *  before. `screenshotHint` is a short label (e.g. "nmap scan result") for
 *  steps where a real screenshot would matter; null when a plain text
 *  transcript is enough. */
export type TerminalStep = {
  command: string;
  observation: string;
  screenshotHint: string | null;
};

/** Sections the user can choose to generate. "aim" is always included (it is
 *  the practical's heading/title); the rest are opt-in via the SectionPicker. */
export const PRACTICAL_SECTIONS = [
  "aim",
  "theory",
  "algorithm",
  "code",
  "output",
  "conclusion"
] as const;
export type PracticalSection = (typeof PRACTICAL_SECTIONS)[number];

/** Sections the user can toggle. "aim" is intentionally excluded — it always renders. */
export const OPTIONAL_SECTIONS: PracticalSection[] = [
  "theory",
  "algorithm",
  "code",
  "output",
  "conclusion"
];

export const SECTION_LABELS: Record<PracticalSection, string> = {
  aim: "Aim",
  theory: "Theory",
  algorithm: "Algorithm",
  code: "Code",
  output: "Expected Output",
  conclusion: "Conclusion"
};

/** Maps a section key to the corresponding PracticalResult field. The "output"
 *  section is stored as `expectedOutput`. */
export const SECTION_TO_FIELD: Record<PracticalSection, keyof PracticalResult> = {
  aim: "aim",
  theory: "theory",
  algorithm: "algorithm",
  code: "code",
  output: "expectedOutput",
  conclusion: "conclusion"
};

/** Normalizes an arbitrary sections list: always includes "aim", dedupes,
 *  preserves canonical order, and falls back to all sections when empty. */
export function normalizeSections(input: unknown): PracticalSection[] {
  const valid = new Set<PracticalSection>(
    Array.isArray(input)
      ? (input.filter(
          (s): s is PracticalSection => (PRACTICAL_SECTIONS as readonly string[]).includes(s as string)
        ) as PracticalSection[])
      : []
  );
  valid.add("aim");
  const ordered = PRACTICAL_SECTIONS.filter((s) => valid.has(s));
  // If nothing but the forced "aim" survived from an empty/invalid input, generate everything.
  return ordered.length <= 1 && !Array.isArray(input) ? [...PRACTICAL_SECTIONS] : ordered;
}

/** Every field optional so unselected sections simply don't appear in the result. */
export type PracticalResult = {
  aim?: string;
  theory?: string;
  algorithm?: string;
  code?: string;
  expectedOutput?: string;
  conclusion?: string;
  /** Populated instead of `expectedOutput` when the resolved environment is
   *  "linux"/"kali" and the "output" section was requested — see
   *  resolveEffectiveEnvironment/isTerminalEnvironment above. */
  steps?: TerminalStep[];
};

/** Accepts any resolved language string, not just the built-in union — a
 *  custom language (see lib/language.ts) falls through to the default case,
 *  so new languages never require a change here. */
export function getLanguagePromptHint(language: string): string {
  if (language.includes(STACK_SEPARATOR)) {
    return `This is a multi-technology stack (${language}). Write theory, algorithm, code, and expected output that plausibly involve all of these technologies working together (e.g. a frontend talking to a backend talking to a database), keeping each piece idiomatic to its own technology.`;
  }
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
      return `Use ${language} syntax and idiomatic structure, and keep any code compilable/runnable in that language.`;
  }
}
