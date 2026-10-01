/**
 * Global search: the single source of truth for what LabDraft is searchable
 * for, and for the deep links a result navigates to.
 *
 * Two rules shape this file:
 *
 *  1. **Nothing is hardcoded twice.** Every searchable language, technology,
 *     category and subject is derived from the lists that already drive the
 *     selectors (`lib/ai-types.ts`, `lib/technologies.ts`,
 *     `lib/general-practical.ts`). Adding a subject there makes it
 *     searchable here with no edit.
 *  2. **A result carries a complete selection, not just a page.** Every
 *     `href` encodes the destination *and* every choice the user would
 *     otherwise have to re-make (lab type, single/multiple, language or
 *     category+subject), so selecting a result lands on a form that is
 *     ready to generate. `PRACTICAL_PARAMS` / `CODE_STUDIO_PARAMS` are the
 *     shared param vocabulary the pages read back.
 *
 * This module is pure and framework-free — it is unit tested directly and
 * carries no React import, so the palette UI can be code-split away from it.
 */
import { PRACTICAL_LANGUAGES } from "./ai-types";
import { TECHNOLOGIES } from "./technologies";
import { CATALOG_SUBJECTS, SUBJECT_BRANCHES } from "./subjects/catalog";
import { suggestedLanguageForSubject } from "./subjects/language-suggestion";

/** Which product a result belongs to. Drives the icon and accent color. */
export type SearchProduct = "programming-lab" | "general-practical" | "code-studio" | "page";

/** Maps onto the existing `data-accent` scopes in globals.css — the palette
 *  sets this on the result row so a result reads in its product's color
 *  without introducing a single new hex value. */
export type SearchAccent = "copper" | "rust" | "cyan" | null;

export type SearchEntry = {
  id: string;
  product: SearchProduct;
  /** Primary line, e.g. "Python (Single Practical)". */
  title: string;
  /** Where this lands, e.g. "Engineering Lab Manual". */
  destination: string;
  description: string;
  href: string;
  accent: SearchAccent;
  /** Extra match terms that should not be shown in the title. */
  keywords: string[];
  /** Ranking nudge, applied on top of the text score. Tiered by intent
   *  rather than tuned per entry: a product's own landing row must outrank
   *  its 40 subject rows when its name is typed, and a subject match should
   *  lead with the generator that owns it before its Code Studio namesake
   *  ("Python" -> Engineering Lab Manual single, multiple, then Code Studio).
   *  See SEARCH_BOOST below for the four values in play. */
  boost: number;
};

/** The four ranking tiers. Kept together so relative order is a property of
 *  this table, not of arithmetic scattered across the builders below. */
export const SEARCH_BOOST = {
  /** A product itself — "Engineering Lab Manual", "Code Studio". */
  product: 300,
  bulk: 260,
  /** A subject/language in the generator that owns it. */
  primarySingle: 140,
  primaryMultiple: 120,
  /** The same technology inside Code Studio. */
  codeStudio: 50,
  page: 0
} as const;

export const PRODUCT_ACCENT: Record<SearchProduct, SearchAccent> = {
  "programming-lab": "copper",
  "general-practical": "rust",
  "code-studio": "cyan",
  page: null
};

/** Query-param vocabulary for /practical. Read by app/practical/page.tsx. */
export const PRACTICAL_PARAMS = {
  type: "type",
  mode: "mode",
  language: "language",
  category: "category",
  subject: "subject"
} as const;

/** Query-param vocabulary for /code-studio. */
export const CODE_STUDIO_PARAMS = {
  language: "language",
  mode: "mode"
} as const;

export type PracticalEntryMode = "single" | "multiple";

function query(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

export function buildProgrammingHref(opts: {
  mode?: PracticalEntryMode;
  language?: string;
  subject?: string;
}): string {
  return `/practical${query({
    [PRACTICAL_PARAMS.type]: "programming",
    [PRACTICAL_PARAMS.mode]: opts.mode,
    [PRACTICAL_PARAMS.language]: opts.language,
    [PRACTICAL_PARAMS.subject]: opts.subject
  })}`;
}

export function buildGeneralHref(opts: {
  mode?: PracticalEntryMode;
  category?: string;
  subject?: string;
}): string {
  return `/practical${query({
    [PRACTICAL_PARAMS.type]: "general",
    [PRACTICAL_PARAMS.mode]: opts.mode,
    [PRACTICAL_PARAMS.category]: opts.category,
    [PRACTICAL_PARAMS.subject]: opts.subject
  })}`;
}

export function buildCodeStudioHref(opts: { language?: string; mode?: "simulate" | "generate" }): string {
  return `/code-studio${query({
    [CODE_STUDIO_PARAMS.language]: opts.language,
    [CODE_STUDIO_PARAMS.mode]: opts.mode
  })}`;
}

const MODE_LABEL: Record<PracticalEntryMode, string> = {
  single: "Single Practical",
  multiple: "Multiple Practicals"
};

/** Landing entries — the products themselves, ranked above their contents. */
const PRODUCT_ENTRIES: SearchEntry[] = [
  {
    id: "product:programming-lab",
    product: "programming-lab",
    title: "Engineering Lab Manual",
    destination: "Lab Manual Generator",
    description: "Aim to theory, algorithm, code and output — formatted and ready.",
    href: buildProgrammingHref({}),
    accent: PRODUCT_ACCENT["programming-lab"],
    keywords: ["programming", "coding", "lab manual", "practical", "generator", "code"],
    boost: SEARCH_BOOST.product
  },
  {
    id: "product:general-practical",
    product: "general-practical",
    title: "General Practical",
    destination: "Lab Manual Generator",
    description: "Science and engineering labs beyond code — procedures, observations and results.",
    href: buildGeneralHref({}),
    accent: PRODUCT_ACCENT["general-practical"],
    keywords: ["general", "science", "non programming", "experiment", "practical", "lab"],
    boost: SEARCH_BOOST.product
  },
  {
    id: "product:code-studio",
    product: "code-studio",
    title: "Code Studio",
    destination: "Code Studio",
    description: "Simulate terminal output or generate code in an IDE-style workspace.",
    href: buildCodeStudioHref({}),
    accent: PRODUCT_ACCENT["code-studio"],
    keywords: ["studio", "ide", "terminal", "simulate", "output", "generate code"],
    boost: SEARCH_BOOST.product
  },
  {
    id: "product:bulk",
    product: "programming-lab",
    title: "Bulk Generation",
    destination: "Lab Manual Generator",
    description: "Generate a whole semester of practicals into one combined manual.",
    href: buildProgrammingHref({ mode: "multiple" }),
    accent: PRODUCT_ACCENT["programming-lab"],
    keywords: ["bulk", "multiple", "batch", "semester", "combined", "manual"],
    boost: SEARCH_BOOST.bulk
  }
];

const PAGE_ENTRIES: SearchEntry[] = [
  {
    id: "page:home",
    product: "page",
    title: "Home",
    destination: "LabDraft",
    description: "The LabDraft landing page.",
    href: "/",
    accent: null,
    keywords: ["home", "landing", "start"],
    boost: SEARCH_BOOST.page
  },
  {
    id: "page:feedback",
    product: "page",
    title: "Feedback",
    destination: "LabDraft",
    description: "Report a bug, request a feature, or send a note.",
    href: "/feedback",
    accent: null,
    keywords: ["feedback", "bug", "support", "contact", "help"],
    boost: SEARCH_BOOST.page
  },
  {
    id: "page:privacy",
    product: "page",
    title: "Privacy Policy",
    destination: "Legal",
    description: "What LabDraft stores, and what it does not.",
    href: "/privacy",
    accent: null,
    keywords: ["privacy", "policy", "data", "legal"],
    boost: SEARCH_BOOST.page
  },
  {
    id: "page:terms",
    product: "page",
    title: "Terms of Service",
    destination: "Legal",
    description: "Terms covering use of LabDraft.",
    href: "/terms",
    accent: null,
    keywords: ["terms", "service", "legal", "conditions"],
    boost: SEARCH_BOOST.page
  },
  {
    id: "page:changelog",
    product: "page",
    title: "Changelog",
    destination: "LabDraft",
    description: "Release history and product roadmap.",
    href: "/changelog",
    accent: null,
    keywords: ["changelog", "releases", "updates", "roadmap", "version", "history", "whats new"],
    boost: SEARCH_BOOST.page
  },
  {
    id: "page:dashboard",
    product: "page",
    title: "Dashboard",
    destination: "Your account",
    description: "Saved practicals, usage and recent account activity.",
    href: "/dashboard",
    accent: null,
    keywords: ["dashboard", "account", "usage", "recent"],
    boost: SEARCH_BOOST.page
  },
  {
    id: "page:library",
    product: "page",
    title: "Library",
    destination: "Your account",
    description: "Open, search and manage your saved practicals.",
    href: "/dashboard/practicals",
    accent: null,
    keywords: ["library", "saved", "manuals", "practicals", "history"],
    boost: SEARCH_BOOST.page
  },
  {
    id: "page:favourites",
    product: "page",
    title: "Favourites",
    destination: "Your account",
    description: "Open practicals you marked as favourites.",
    href: "/dashboard/practicals?favorites=true",
    accent: null,
    keywords: ["favorites", "favourites", "starred", "saved"],
    boost: SEARCH_BOOST.page
  },
  {
    id: "page:settings",
    product: "page",
    title: "Settings",
    destination: "Your account",
    description: "Manage profile, appearance and document defaults.",
    href: "/dashboard/settings",
    accent: null,
    keywords: ["settings", "profile", "appearance", "branding", "account"],
    boost: SEARCH_BOOST.page
  }
];

function programmingEntries(): SearchEntry[] {
  const entries: SearchEntry[] = [];
  // "Other" is a free-text escape hatch in the form, not a searchable
  // language — there is nothing to pre-select for it.
  for (const language of PRACTICAL_LANGUAGES.filter((l) => l !== "Other")) {
    for (const mode of ["single", "multiple"] as const) {
      entries.push({
        id: `programming:${language}:${mode}`,
        product: "programming-lab",
        title: `${language} (${MODE_LABEL[mode]})`,
        destination: "Engineering Lab Manual",
        description:
          mode === "single"
            ? `Theory, algorithm, ${language} code and output for one practical.`
            : `Bulk-generate several ${language} practicals into one manual.`,
        href: buildProgrammingHref({ mode, language }),
        accent: PRODUCT_ACCENT["programming-lab"],
        keywords: [language, "programming", "lab manual", MODE_LABEL[mode], mode],
        boost: mode === "single" ? SEARCH_BOOST.primarySingle : SEARCH_BOOST.primaryMultiple
      });
    }
  }
  return entries;
}

function branchLabel(branchId: string): string {
  return SUBJECT_BRANCHES.find((branch) => branch.id === branchId)?.label ?? "Engineering";
}

function programmingSubjectEntries(): SearchEntry[] {
  const entries: SearchEntry[] = [];
  for (const subject of CATALOG_SUBJECTS.filter((row) => row.labType === "programming")) {
    const suggestedLanguage = suggestedLanguageForSubject(subject.name) ?? undefined;
    for (const mode of ["single", "multiple"] as const) {
      entries.push({
        id: `programming-subject:${subject.branchId}:${subject.name}:${mode}`,
        product: "programming-lab",
        title: `${subject.name} (${MODE_LABEL[mode]})`,
        destination: "Engineering Lab Manual",
        description: `${branchLabel(subject.branchId)}${
          suggestedLanguage ? ` — ${suggestedLanguage} suggested` : ""
        }`,
        href: buildProgrammingHref({ mode, subject: subject.name, language: suggestedLanguage }),
        accent: PRODUCT_ACCENT["programming-lab"],
        keywords: [
          subject.name,
          subject.abbreviation ?? "",
          ...subject.aliases,
          branchLabel(subject.branchId),
          "engineering lab manual",
          MODE_LABEL[mode],
          mode
        ].filter(Boolean),
        boost: mode === "single" ? SEARCH_BOOST.primarySingle : SEARCH_BOOST.primaryMultiple
      });
    }
  }
  return entries;
}

function generalEntries(): SearchEntry[] {
  const entries: SearchEntry[] = [];
  for (const subject of CATALOG_SUBJECTS.filter((row) => row.labType === "general")) {
    const categoryLabel = branchLabel(subject.branchId);
    for (const mode of ["single", "multiple"] as const) {
      entries.push({
        id: `general:${subject.branchId}:${subject.name}:${mode}`,
        product: "general-practical",
        title: `${subject.name} (${MODE_LABEL[mode]})`,
        destination: "General Practical",
        description:
          mode === "single"
            ? `${categoryLabel} — aim, theory, procedure, observations and result.`
            : `${categoryLabel} — bulk-generate several ${subject.name} practicals.`,
        href: buildGeneralHref({ mode, category: subject.branchId, subject: subject.name }),
        accent: PRODUCT_ACCENT["general-practical"],
        keywords: [
          subject.name,
          subject.abbreviation ?? "",
          ...subject.aliases,
          categoryLabel,
          "general practical",
          MODE_LABEL[mode],
          mode
        ].filter(Boolean),
        boost: mode === "single" ? SEARCH_BOOST.primarySingle : SEARCH_BOOST.primaryMultiple
      });
    }
  }
  return entries;
}

function codeStudioEntries(): SearchEntry[] {
  return TECHNOLOGIES.map((technology) => ({
    id: `code-studio:${technology}`,
    product: "code-studio" as const,
    title: technology,
    destination: "Code Studio",
    description: `Generate ${technology} code or simulate its output.`,
    href: buildCodeStudioHref({ language: technology }),
    accent: PRODUCT_ACCENT["code-studio"],
    keywords: [technology, "code studio", "simulate", "generate", "output"],
    boost: SEARCH_BOOST.codeStudio
  }));
}

/** The full index, built once at module load (pure data, ~180 rows). */
export const SEARCH_ENTRIES: readonly SearchEntry[] = [
  ...PRODUCT_ENTRIES,
  ...programmingEntries(),
  ...programmingSubjectEntries(),
  ...generalEntries(),
  ...codeStudioEntries(),
  ...PAGE_ENTRIES
];

export function findEntry(id: string): SearchEntry | undefined {
  return SEARCH_ENTRIES.find((entry) => entry.id === id);
}

/** Shown when the palette opens with an empty query and no history. */
export const POPULAR_QUERIES: readonly string[] = ["Python", "Kali Linux", "Image Processing", "Java", "Biology", "SQL"];

/** Exported so the subject picker normalizes queries identically. */
export const normalizeQuery = (value: string) => value.toLowerCase().replace(/\s+/g, " ").trim();

const normalize = normalizeQuery;

/**
 * Scores one haystack against a normalized query.
 *
 * Tiered rather than a single distance metric, because the tiers map onto
 * what a user means: an exact word is what they typed, a prefix is what they
 * were about to type, and a subsequence ("pyth" → "Python", "hcss" →
 * "HTML/CSS") is the forgiving fallback that makes the palette feel fuzzy
 * without ever ranking a coincidence above a real match.
 */
export function scoreText(haystack: string, needle: string): number {
  const text = normalize(haystack);
  if (!text) return 0;
  if (text === needle) return 1000;
  if (text.startsWith(needle)) return 800 - Math.min(200, text.length - needle.length);

  const wordBoundary = new RegExp(`(^|[^a-z0-9])${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i");
  if (wordBoundary.test(text)) return 620 - Math.min(150, text.length - needle.length);
  if (text.includes(needle)) return 460 - Math.min(150, text.length - needle.length);

  // Subsequence: every needle character appears in order. Keep this fallback
  // to short abbreviations/partial words only. Applying it to long words made
  // unrelated rows match queries such as "Kali Linux" merely because their
  // letters happened to occur in the same order.
  if (needle.length > 4) return 0;

  // Scored by how
  // tightly packed the match is, so "sql" beats a scattered coincidence.
  let index = 0;
  let firstHit = -1;
  let lastHit = -1;
  for (let i = 0; i < text.length && index < needle.length; i++) {
    if (text[i] === needle[index]) {
      if (firstHit < 0) firstHit = i;
      lastHit = i;
      index++;
    }
  }
  if (index < needle.length) return 0;
  const span = lastHit - firstHit + 1;
  return Math.max(60, 300 - (span - needle.length) * 8 - firstHit * 2);
}

/** Best score across an entry's searchable text, plus its boost. */
export function scoreEntry(entry: SearchEntry, rawQuery: string): number {
  const needle = normalize(rawQuery);
  if (!needle) return 0;

  let best = scoreText(entry.title, needle) * 1.0;
  best = Math.max(best, scoreText(entry.destination, needle) * 0.72);
  for (const keyword of entry.keywords) {
    best = Math.max(best, scoreText(keyword, needle) * 0.94);
  }
  best = Math.max(best, scoreText(entry.description, needle) * 0.4);
  return best <= 0 ? 0 : best + entry.boost;
}

export const SEARCH_RESULT_LIMIT = 8;

/**
 * Ranked results for a query. Multi-word queries must match every word
 * ("biology multiple" → the Biology bulk row), scored by the weakest word so
 * one strong term cannot carry an unrelated one.
 */
export function searchEntries(rawQuery: string, limit = SEARCH_RESULT_LIMIT): SearchEntry[] {
  const needle = normalize(rawQuery);
  if (!needle) return [];
  const words = needle.split(" ").filter(Boolean);

  const scored: { entry: SearchEntry; score: number }[] = [];
  for (const entry of SEARCH_ENTRIES) {
    let total = 0;
    let worst = Number.POSITIVE_INFINITY;
    for (const word of words) {
      const score = scoreEntry(entry, word);
      if (score <= 0) {
        worst = 0;
        break;
      }
      total += score;
      worst = Math.min(worst, score);
    }
    if (worst <= 0) continue;
    scored.push({ entry, score: total / words.length + worst * 0.25 });
  }

  scored.sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title));
  return scored.slice(0, limit).map((row) => row.entry);
}

/** Entries shown before the user types anything. */
export function defaultEntries(recentIds: readonly string[], limit = SEARCH_RESULT_LIMIT): SearchEntry[] {
  const recent = recentIds.map(findEntry).filter((entry): entry is SearchEntry => Boolean(entry));
  const seen = new Set(recent.map((entry) => entry.id));
  const suggested = PRODUCT_ENTRIES.filter((entry) => !seen.has(entry.id));
  return [...recent, ...suggested].slice(0, limit);
}
