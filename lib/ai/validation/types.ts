/**
 * Universal validation contract for the AI Quality Engine (Phase 1.1).
 *
 * Every validator — Programming Lab, General Practical, Code Studio — returns
 * the SAME shape, so a caller can treat validation results uniformly no matter
 * which generator produced the content. Nothing here imports a provider, the
 * gateway, or any generation code: this layer inspects finished output only.
 *
 * The engine NEVER regenerates or mutates content. `repairSuggestions` are
 * plain-language hints for a human or a future repair pass; they are advice,
 * not edits.
 */

/** A machine-readable identifier for one kind of defect, so callers can react
 *  to a specific problem (e.g. `missing-section`) without string-matching the
 *  human message. Kept open-ended (`string`) so new checks need no change to
 *  this file. */
export type IssueCode = string;

/** Severity is intentionally binary at the item level — an item is either an
 *  `issue` (hard: fails validation) or a `warning` (soft: worth surfacing but
 *  not disqualifying). The overall `passed` flag keys off issues only. */
export type IssueSeverity = "issue" | "warning";

export type ValidationIssue = {
  code: IssueCode;
  /** Which section/field the defect belongs to, when it maps to one. Uses the
   *  generator's own section vocabulary (e.g. "theory", "Observations",
   *  "code"). Omitted for whole-document defects. */
  section?: string;
  /** One human-readable sentence describing the defect. Safe to show in a
   *  developer/debug context; never contains provider internals. */
  message: string;
};

/**
 * The single result shape every validator returns.
 *
 * - `passed`   — true when there are zero hard issues. Warnings never fail.
 * - `score`    — 0–100 quality estimate: starts at 100, each issue and warning
 *                deducts a weight, clamped. A rough signal, not a grade.
 * - `issues`   — hard defects (missing/empty required sections, placeholder
 *                text, broken code fences, wrong language, ...).
 * - `warnings` — soft defects (weak cross-references, missing-but-optional
 *                content, heuristics that can false-positive).
 * - `missingSections` — the subset of required sections that are absent or
 *                empty, as bare section keys, for a caller that just wants
 *                "what's not here".
 * - `repairSuggestions` — plain-language, non-destructive hints. No content.
 */
export type ValidationResult = {
  passed: boolean;
  score: number;
  issues: ValidationIssue[];
  warnings: ValidationIssue[];
  missingSections: string[];
  repairSuggestions: string[];
};

/** Per-severity score deductions. Issues bite hard; warnings nibble. Chosen so
 *  a single missing required section drops a result well out of "good", while
 *  a handful of soft heuristics only dents it. */
export const SCORE_WEIGHTS = {
  issue: 18,
  warning: 5
} as const;
