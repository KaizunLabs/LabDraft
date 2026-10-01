import { STACK_SEPARATOR } from "./technologies";

/**
 * The Engineering Lab Manual's single-language picker.
 *
 * DELIBERATELY NOT the same list as TECHNOLOGIES in lib/technologies.ts, and
 * deliberately not a subset of it. The two answer different questions:
 *
 *   PRACTICAL_LANGUAGES  "which language is this practical written in?" — a
 *                        short list matching what a college lab actually sets,
 *                        with "HTML/CSS" as ONE entry because a web-page
 *                        practical is never one without the other, and an
 *                        "Other" escape hatch because a syllabus can name
 *                        anything.
 *   TECHNOLOGIES         "what is Code Studio running / what is in this
 *                        stack?" — a long list of separately selectable
 *                        technologies, where HTML and CSS are distinct because
 *                        you can genuinely pick one alone, and with no "Other"
 *                        because every entry maps to real sandbox and prompt
 *                        behaviour that a free-text value would have nothing
 *                        to key off.
 *
 * Merging them was considered and rejected: it would either force "Other" into
 * Code Studio (where it cannot execute) or split HTML/CSS in the practical
 * form (where the split is meaningless). They are kept in step by hand, which
 * is cheap because both change rarely.
 *
 * The subject catalog (lib/subjects/catalog.ts) is a third, independent thing
 * again — what the practical is ABOUT, not what it is written in.
 */
export const PRACTICAL_LANGUAGES = [
  "Python",
  "C",
  "C++",
  "Java",
  "HTML/CSS",
  "SQL",
  "Other",
  "Not applicable"
] as const;

export type PracticalLanguage = (typeof PRACTICAL_LANGUAGES)[number];

/** How a generated programming practical obtains runtime values. "auto"
 * preserves simple algorithm demos while requiring genuinely interactive
 * applications (calculators, menus, booking systems, etc.) to read input. */
export const PROGRAM_INPUT_MODES = ["auto", "interactive", "fixed"] as const;
export type ProgramInputMode = (typeof PROGRAM_INPUT_MODES)[number];

/** Where the generated practical is meant to be run/demonstrated. Controls
 *  both the AI prompt (real terminal transcript vs. plain program output)
 *  and the Output rendering (dark terminal block vs. light code shading) —
 *  see getLanguagePromptHint's sibling resolveEffectiveEnvironment below.
 *  "auto" (the default sent by every existing caller) infers from the
 *  language string, so nothing that predates this field changes behavior. */
export const PRACTICAL_ENVIRONMENTS = [
  "auto",
  "ide",
  "linux",
  "kali",
  "bash",
  "powershell",
  "cmd",
  "terminal"
] as const;
export type PracticalEnvironment = (typeof PRACTICAL_ENVIRONMENTS)[number];
export type ResolvedPracticalEnvironment = Exclude<PracticalEnvironment, "auto">;

export type EnvironmentOption = {
  value: PracticalEnvironment;
  label: string;
  description: string;
  aliases: string[];
};

export const ENVIRONMENT_OPTIONS: readonly EnvironmentOption[] = [
  {
    value: "auto",
    label: "Auto-detect",
    description: "Infer automatically from language & execution context",
    aliases: ["auto", "default", "automatic", "smart"]
  },
  {
    value: "bash",
    label: "Bash / Shell",
    description: "Unix / Linux / macOS shell environment",
    aliases: ["bash", "sh", "zsh", "unix", "shell", "mac"]
  },
  {
    value: "linux",
    label: "Linux Shell",
    description: "Linux command-line environment",
    aliases: ["linux", "ubuntu", "debian"]
  },
  {
    value: "powershell",
    label: "PowerShell",
    description: "Windows PowerShell environment",
    aliases: ["powershell", "ps", "pwsh", "windows"]
  },
  {
    value: "cmd",
    label: "CMD",
    description: "Windows Command Prompt environment",
    aliases: ["cmd", "command prompt", "batch", "dos", "windows"]
  },
  {
    value: "terminal",
    label: "Terminal",
    description: "Generic terminal / command-line environment",
    aliases: ["terminal", "cli", "console", "command-line"]
  },
  {
    value: "kali",
    label: "Kali Linux",
    description: "Kali Linux penetration testing & security tools",
    aliases: ["kali", "security", "hacking", "pentest", "nmap"]
  },
  {
    value: "ide",
    label: "IDE / Code Editor",
    description: "Standard code editor (VS Code, IntelliJ, etc.)",
    aliases: ["ide", "editor", "vscode", "visual studio", "intellij", "pycharm", "gui"]
  }
] as const;

export const ENVIRONMENT_LABELS: Record<PracticalEnvironment, string> = {
  auto: "Auto-detect",
  ide: "IDE / Code Editor",
  linux: "Linux Shell",
  kali: "Kali Linux",
  bash: "Bash / Shell",
  powershell: "PowerShell",
  cmd: "CMD",
  terminal: "Terminal"
};

/** Resolves "auto" against the language/subject text so the caller never has
 *  to special-case it — an explicit environment selection always wins.
 *  Keyword-based on purpose: this only decides prompt style and rendering,
 *  never validity, so a wrong guess is a cosmetic miss, not a broken request. */
export function resolveEffectiveEnvironment(
  environment: PracticalEnvironment,
  language: string,
  subject?: string
): ResolvedPracticalEnvironment {
  if (environment !== "auto") return environment;

  const haystack = `${language} ${subject ?? ""}`.toLowerCase();
  if (/\bkali\b/.test(haystack)) return "kali";
  if (/powershell|\bpwsh\b/.test(haystack)) return "powershell";
  if (/command prompt|\bcmd\b|\bbatch\b/.test(haystack)) return "cmd";
  if (/\bbash\b|\bzsh\b|\bfish\b|\bunix\b/.test(haystack)) return "bash";
  if (/\blinux\b|\bubuntu\b|\bdebian\b/.test(haystack)) return "linux";
  if (/\bterminal\b|command[- ]line|\bcli\b/.test(haystack)) return "terminal";
  // Deliberately NOT "console": "Console Application" is a standard C#/Java
  // IDE practical, and matching it would turn those into terminal transcripts.
  if (/shell/.test(haystack)) return "bash";
  return "ide";
}

/** True for the environments that render as a real terminal transcript
 *  (steps[]) instead of a single Code + Output pair. */
export function isTerminalEnvironment(environment: string): boolean {
  return (
    environment === "linux" ||
    environment === "kali" ||
    environment === "bash" ||
    environment === "powershell" ||
    environment === "cmd" ||
    environment === "terminal"
  );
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
  /** Tool-native structured data for the step's screenshot slot, when the
   *  model can produce it (see ScreenshotSpec). Optional and additive: a
   *  step with a `screenshotHint` but no `screenshot` still renders a
   *  faithful terminal skin from `command`/`observation`, and a malformed
   *  `screenshot` is dropped rather than failing the whole generation. */
  screenshot?: ScreenshotSpec | null;
};

/** One open port row in an nmap report. */
export type NmapPort = {
  port: number;
  state: string;
  service: string;
  version: string;
};

/** One packet row in a Wireshark capture. */
export type WiresharkPacket = {
  no: number;
  time: string;
  src: string;
  dst: string;
  proto: string;
  length: number;
  info: string;
};

/**
 * Tool-native structured data for a screenshot step, discriminated by `tool`.
 * Each variant maps to one HTML/CSS skin (lib/screenshots/skins) that renders
 * a pixel-faithful replica of that tool's window from these fields — so the
 * captured PNG matches the real tool's chrome/layout while its content is the
 * model's own generated data. All variants are optional to the pipeline: an
 * absent or invalid spec falls back to the terminal skin (command + stdout).
 */
/**
 * Which desktop the auto-rendered terminal figure imitates.
 *
 * Separate from `variant` (which shell/distro) because the two are orthogonal
 * questions that happen to be answered together: `variant` decides the prompt
 * for a Linux window, while `os` decides the window chrome. An explicit
 * shell environment always wins over the desktop styling. The default is macOS unless a user,
 * reference profile, or explicit environment supplies a stronger choice.
 */
export const TERMINAL_OS_OPTIONS = ["mac", "windows"] as const;
export type TerminalOs = (typeof TERMINAL_OS_OPTIONS)[number];

export const DEFAULT_TERMINAL_OS: TerminalOs = "mac";

export const TERMINAL_OS_LABELS: Record<TerminalOs, string> = {
  mac: "macOS",
  windows: "Windows"
};

export function isTerminalOs(value: unknown): value is TerminalOs {
  return typeof value === "string" && (TERMINAL_OS_OPTIONS as readonly string[]).includes(value);
}

/**
 * Resolves effective TerminalOs following the strict priority order:
 * 1. Explicit user selection (`userTerminalOs`)
 * 2. ReferenceProfile suggestion (`referenceProfile?.visuals?.terminalOs`)
 * 3. DEFAULT_TERMINAL_OS ("mac")
 */
export function resolveEffectiveTerminalOs(
  userTerminalOs?: TerminalOs,
  referenceProfile?: { visuals?: { terminalOs?: TerminalOs } }
): TerminalOs {
  if (isTerminalOs(userTerminalOs)) return userTerminalOs;
  if (isTerminalOs(referenceProfile?.visuals?.terminalOs)) return referenceProfile.visuals.terminalOs;
  return DEFAULT_TERMINAL_OS;
}

export type ScreenshotSpec =
  | {
      tool: "terminal";
      variant: "kali" | "linux";
      environment?: Exclude<ResolvedPracticalEnvironment, "ide">;
      command: string;
      stdout: string;
      os?: TerminalOs;
    }
  | { tool: "nmap"; target: string; startedAt: string; elapsed: string; ports: NmapPort[]; os?: TerminalOs }
  | { tool: "jadx"; className: string; packageTree: string[]; decompiledJava: string; os?: TerminalOs }
  | { tool: "wireshark"; filter: string; packets: WiresharkPacket[]; os?: TerminalOs }
  | { tool: "metasploit"; command: string; output: string; os?: TerminalOs }
  | { tool: "burp"; host: string; method: string; path: string; requestRaw: string; responseRaw: string; os?: TerminalOs }
  | {
      tool: "vscode";
      filename: string;
      language: string;
      code: string;
      terminalOutput: string;
      os?: TerminalOs;
    }
  | { tool: "console"; title: string; command: string; stdout: string; os?: TerminalOs }
  | { tool: "table"; title: string; columns: string[]; rows: string[][]; os?: TerminalOs }
  | { tool: "diagram"; title: string; svg: string; os?: TerminalOs }
  | { tool: "gui"; title: string; app: GuiApp; svg: string; os?: TerminalOs };

/** Canonical execution evidence derived by the server from the accepted code. */
export type ExecutionDescriptor = {
  filename: string;
  command: string;
  inputLines: string[];
  /** Java public class or another language-specific entry point, when known. */
  entryPoint?: string;
};

/** One algorithm's explicit cost analysis. Keeping time, working memory, and
 * stored-result memory separate prevents the common DAA mistake of reporting
 * only recursion depth while ignoring the cost of materialising every answer. */
export type ComplexityRow = {
  algorithm: string;
  time: string;
  auxiliarySpace: string;
  outputSpace: string;
};

/** A compact edge-case record rendered as a real table in preview and export.
 * `count` is text rather than a number because some outputs are naturally
 * expressed as "N/A" or a formula. */
export type PracticalTestCase = {
  scenario: string;
  input: string;
  expected: string;
  count?: string;
};

/** Whether the displayed output came from execution or remains a model-written
 * expectation. Consumers must preserve this distinction instead of presenting
 * an unexecuted prediction as terminal evidence. */
export type OutputVerification = {
  status: "verified" | "unverified";
  engine: "sandbox" | "local-jdk" | "model" | "manual";
  note?: string;
};

/** Which toolkit's window chrome to draw around a `gui` figure. */
export const GUI_APPS = ["tkinter", "pygame", "matplotlib", "generic"] as const;
export type GuiApp = (typeof GUI_APPS)[number];

/** The tool discriminators, for prompt/validation reuse. */
export const SCREENSHOT_TOOLS = [
  "terminal",
  "nmap",
  "jadx",
  "wireshark",
  "metasploit",
  "burp",
  "vscode",
  "console",
  "table",
  "diagram",
  "gui"
] as const;
export type ScreenshotTool = (typeof SCREENSHOT_TOOLS)[number];

/**
 * A figure anchored to a section rather than to a terminal step — the
 * mechanism that lets any practical (IDE, stack, or General Lab) carry
 * generated figures, not just linux/kali ones. The model chooses both the
 * anchor and the kind; `caption` is the "Figure: ..." label under it.
 *
 * Step screenshots (TerminalStep.screenshot) are unchanged and keep their own
 * slot namespace — figures are additive, never a replacement.
 */
export type PracticalFigure = {
  /** Which section this figure belongs under. */
  section: PracticalSection;
  caption: string;
  spec: ScreenshotSpec;
};

/** Upper bound on figures the model may attach to one practical, so a
 *  generous prompt can't produce a manual that is mostly pictures. */
export const MAX_FIGURES_PER_PRACTICAL = 4;

/** Optional free-text "additional instructions for the AI" field, offered
 *  alongside the aim/subject/language inputs on every generation form
 *  (Programming Lab, Code Studio — General Practical has its own identical
 *  bound in lib/general-practical.ts). Same length bound as General's. */
export const MAX_INSTRUCTIONS_LENGTH = 1000;

/** A programming practical may include a full assignment specification, not
 * just a one-line aim. Keep the same bound in the form, bulk preflight, and
 * API so parsed multi-paragraph aims are not rejected after a batch starts. */
export const MAX_PROGRAMMING_AIM_LENGTH = 2000;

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

/**
 * One labelled code block within the Code section.
 *
 * Exists because a multi-technology practical has genuinely separate source
 * per technology — an HTML page, its stylesheet and the Python backend are
 * three files, not one. Before this they were forced into a single `code`
 * string (the only shape the schema allowed), which merged three languages
 * into an unlabelled blob AND handed that blob to normalizeCodeBlock under the
 * joined language name "Python + HTML + CSS" — where the `#` comment-stripper
 * ran (no C-family match) and truncated CSS hex colours, while the `//`
 * stripper was skipped (the joined name contains "python"). Splitting the
 * field is what lets each block be normalized under its OWN language.
 *
 * `label` subdivides a technology that warrants more than one block (e.g. two
 * HTML pages, or a schema file separate from its queries). Null when the
 * technology has exactly one block, which is the common case.
 */
export type CodeBlock = {
  /** The technology this block is written in — one of the user's selected
   *  technologies, verbatim, so it can be used both as the display label and
   *  as the language passed to normalizeCodeBlock. */
  technology: string;
  /** Optional finer label within the technology, e.g. a filename. */
  label?: string | null;
  code: string;
};

/** Every field optional so unselected sections simply don't appear in the result. */
export type PracticalResult = {
  /** Concise display/index title. The full user request remains in
   * `problemStatement` and is never used as a cramped page heading. */
  title?: string;
  /** Original user problem/title; server-owned and never copied from model JSON. */
  problemStatement?: string;
  aim?: string;
  theory?: string;
  algorithm?: string;
  assumptions?: string[];
  complexityAnalysis?: ComplexityRow[];
  testCases?: PracticalTestCase[];
  /** Single-technology practicals only — unchanged in shape and meaning. */
  code?: string;
  /** Multi-technology (stack) practicals only: one or more labelled blocks per
   *  selected technology, in selection order. Mutually exclusive with `code`
   *  in practice — a stack job populates this, a single-language job
   *  populates `code` — so every renderer checks `codeBlocks` first and falls
   *  back to `code`. */
  codeBlocks?: CodeBlock[];
  expectedOutput?: string;
  outputVerification?: OutputVerification;
  conclusion?: string;
  /** Populated instead of `expectedOutput` when the resolved environment is
   *  "linux"/"kali" and the "output" section was requested — see
   *  resolveEffectiveEnvironment/isTerminalEnvironment above. */
  steps?: TerminalStep[];
  /** Section-anchored figures, available in every environment. Empty/absent
   *  when the model judged that no figure would help. */
  figures?: PracticalFigure[];
  /** Server-derived filename, run command, and represented stdin. */
  execution?: ExecutionDescriptor;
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
