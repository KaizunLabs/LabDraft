/**
 * Reusable, provider-agnostic validation primitives.
 *
 * These are the shared building blocks every validator composes: emptiness,
 * placeholder detection, code-fence integrity, language fingerprinting, token
 * overlap. Each is a pure function over plain strings — no knowledge of
 * PracticalResult, providers, or routes — so they are trivially testable and
 * equally usable by a future validator (reviewer, diagram, ...).
 */

import type { IssueSeverity, ValidationIssue, ValidationResult } from "@/lib/ai/validation/types";
import { SCORE_WEIGHTS } from "@/lib/ai/validation/types";

/** True when a value carries no meaningful content: absent, non-string, or
 *  whitespace-only. The baseline "does this section exist" test. */
export function isBlank(value: unknown): value is null | undefined | "" {
  return typeof value !== "string" || value.trim().length === 0;
}

/** Collapsed length in non-whitespace terms — used to flag a section that is
 *  technically present but too thin to be real content (e.g. "N/A", "-"). */
export function meaningfulLength(value: string): number {
  return value.replace(/\s+/g, " ").trim().length;
}

/**
 * Placeholder / filler patterns that mean the model stubbed the section
 * instead of writing it. Deliberately broad but anchored to whole words so a
 * legitimate sentence ("update the todo list app") does not trip "TODO".
 */
const PLACEHOLDER_PATTERNS: { label: string; re: RegExp }[] = [
  // The CODE-MARKER convention: uppercase TODO/FIXME/XXX, or a "todo:" tag —
  // not any prose "todo", so "a todo list app" does not trip while
  // "// TODO: implement" does.
  { label: "TODO marker", re: /\b(?:TODO|FIXME|XXX)\b|\btodo\s*:/ },
  { label: "Lorem Ipsum", re: /\blorem\s+ipsum\b/i },
  { label: '"insert ... here" placeholder', re: /\binsert\b[^.\n]{0,40}\bhere\b/i },
  { label: '"your ... here" placeholder', re: /\byour\b[^.\n]{0,30}\bhere\b/i },
  { label: "bracketed placeholder", re: /\[(?:insert|placeholder|todo|your\b[^\]]*|\.\.\.)\]/i },
  { label: "angle-bracket placeholder", re: /<(?:insert|placeholder|your[_\s-][^>]*)>/i },
  { label: "ellipsis stub", re: /(?:^|\n)\s*\.\.\.\s*(?:\n|$)/ },
  { label: "placeholder stub", re: /(?:^|\n)\s*placeholder\s*[.:]?\s*(?:\n|$)/i },
  { label: "coming-soon stub", re: /\b(?:to be (?:added|filled|completed|determined)|tbd|coming soon)\b/i }
];

/** Returns the label of the first placeholder pattern found, or null. */
export function findPlaceholder(value: string): string | null {
  for (const { label, re } of PLACEHOLDER_PATTERNS) {
    if (re.test(value)) return label;
  }
  return null;
}

/**
 * Checks Markdown code-fence integrity: an even number of ``` markers. The
 * generators are prompted to emit code WITHOUT fences, so an odd count is a
 * strong "broken code block" signal — the model wrapped it and got cut off.
 */
export function hasBalancedCodeFences(value: string): boolean {
  const fences = value.match(/```/g);
  return fences === null || fences.length % 2 === 0;
}

/** True when the text contains a Markdown code fence at all. */
export function containsCodeFence(value: string): boolean {
  return /```/.test(value);
}

/** The language identifiers the app supports as a first-class selection. */
export type KnownLanguage = "Python" | "C" | "C++" | "Java" | "HTML/CSS" | "SQL";

/**
 * Signature tokens per language — deliberately weighted toward things that are
 * unambiguous within this set. Used both to fingerprint code and to spot a
 * mismatch against the selected language. Heuristic by nature: a wrong guess
 * should only ever downgrade to a WARNING, never a hard failure, because
 * short or trivial snippets are genuinely ambiguous.
 */
const LANGUAGE_SIGNATURES: Record<KnownLanguage, RegExp[]> = {
  Python: [/\bdef\s+\w+\s*\(/, /\bprint\s*\(/, /\bimport\s+\w+/, /\belif\b/, /:\s*(?:\n|$)/, /\b__name__\b/],
  C: [/#include\s*<\w+\.h>/, /\bprintf\s*\(/, /\bscanf\s*\(/, /\bint\s+main\s*\(/],
  "C++": [/#include\s*<\w+>/, /\bstd::/, /\bcout\s*<</, /\bcin\s*>>/, /\bnamespace\b/],
  Java: [/\bpublic\s+class\b/, /\bSystem\.out\.print/, /\bpublic\s+static\s+void\s+main/, /\bimport\s+java\./],
  "HTML/CSS": [/<!DOCTYPE/i, /<html[\s>]/i, /<\/\w+>/, /\bclass\s*=\s*["']/, /\{[^}]*:[^}]*;[^}]*\}/],
  SQL: [/\bSELECT\b/i, /\bINSERT\s+INTO\b/i, /\bCREATE\s+TABLE\b/i, /\bFROM\b/i, /\bWHERE\b/i]
};

/** How many of a language's signatures the code matches (0..n). */
export function languageSignatureScore(code: string, language: KnownLanguage): number {
  return LANGUAGE_SIGNATURES[language].reduce((n, re) => n + (re.test(code) ? 1 : 0), 0);
}

/**
 * The language whose signatures the code matches most strongly, or null when
 * nothing matches (too trivial to tell). Ties resolve to the earliest in the
 * list, which is fine — the caller only uses this to detect a CLEAR mismatch.
 */
export function detectLanguage(code: string): KnownLanguage | null {
  let best: KnownLanguage | null = null;
  let bestScore = 0;
  for (const language of Object.keys(LANGUAGE_SIGNATURES) as KnownLanguage[]) {
    const score = languageSignatureScore(code, language);
    if (score > bestScore) {
      best = language;
      bestScore = score;
    }
  }
  return best;
}

/** Normalizes the app's language strings onto the known set, or null for
 *  "Other"/custom/stack languages where signature checks don't apply. */
export function toKnownLanguage(language: string | undefined): KnownLanguage | null {
  if (!language) return null;
  const known: KnownLanguage[] = ["Python", "C", "C++", "Java", "HTML/CSS", "SQL"];
  return known.find((l) => l.toLowerCase() === language.trim().toLowerCase()) ?? null;
}

/** Lowercased alphanumeric identifiers of length ≥ 3, for cheap semantic
 *  overlap. Not linguistics — just "do these two texts share vocabulary". */
export function tokenize(value: string): Set<string> {
  const tokens = value.toLowerCase().match(/[a-z][a-z0-9_]{2,}/g) ?? [];
  return new Set(tokens);
}

/** Fraction of `needle`'s tokens that also appear in `haystack` (0..1).
 *  Returns 1 for an empty needle (nothing to miss). */
export function tokenOverlap(needle: string, haystack: string): number {
  const a = tokenize(needle);
  if (a.size === 0) return 1;
  const b = tokenize(haystack);
  let shared = 0;
  for (const t of a) if (b.has(t)) shared++;
  return shared / a.size;
}

/**
 * True when `needle` genuinely fails to reference `haystack`: it must carry at
 * least `minTokens` distinct words AND overlap below `threshold`. The token
 * floor is what stops the check from firing on short, legitimately
 * low-vocabulary text — a calculator's output ("Enter a: 3 ... 7") shares no
 * *words* with its code yet is perfectly valid, so a mismatch is only
 * interesting once there is a real block of unrelated prose.
 */
export function weaklyRelated(needle: string, haystack: string, threshold: number, minTokens = 3): boolean {
  if (tokenize(needle).size < minTokens) return false;
  return tokenOverlap(needle, haystack) < threshold;
}

/**
 * Accumulates issues/warnings and renders the final ValidationResult with a
 * clamped score and derived missingSections. Keeps every validator's scoring
 * identical and in one place.
 */
export class ResultBuilder {
  private readonly issues: ValidationIssue[] = [];
  private readonly warnings: ValidationIssue[] = [];
  private readonly missing = new Set<string>();
  private readonly suggestions: string[] = [];

  add(severity: IssueSeverity, issue: ValidationIssue): this {
    (severity === "issue" ? this.issues : this.warnings).push(issue);
    return this;
  }

  issue(code: string, message: string, section?: string): this {
    return this.add("issue", { code, message, section });
  }

  warn(code: string, message: string, section?: string): this {
    return this.add("warning", { code, message, section });
  }

  /** Records a required section as absent AND raises the matching issue in one
   *  call, so the two can never drift apart. */
  missingSection(section: string, message: string): this {
    this.missing.add(section);
    return this.issue("missing-section", message, section);
  }

  suggest(text: string): this {
    if (!this.suggestions.includes(text)) this.suggestions.push(text);
    return this;
  }

  build(): ValidationResult {
    const penalty =
      this.issues.length * SCORE_WEIGHTS.issue + this.warnings.length * SCORE_WEIGHTS.warning;
    const score = Math.max(0, Math.min(100, 100 - penalty));
    return {
      passed: this.issues.length === 0,
      score,
      issues: [...this.issues],
      warnings: [...this.warnings],
      missingSections: [...this.missing],
      repairSuggestions: [...this.suggestions]
    };
  }
}
