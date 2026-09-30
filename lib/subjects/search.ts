/**
 * Typeahead matching and grouping for the subject picker.
 *
 * Scoring reuses lib/search-index.ts's `scoreText` rather than rolling a
 * second fuzzy matcher. That function's tiers (exact > prefix > word boundary
 * > substring > subsequence) are already tuned against the global palette, and
 * two different matchers in one app means two different ideas of what "close
 * enough" feels like.
 *
 * What this module adds on top is the thing subjects need and search entries
 * do not: an abbreviation is not a weaker signal than a name, it is a
 * STRONGER one. A student who types "DAA" means Design and Analysis of
 * Algorithms and nothing else, so an exact abbreviation hit has to outrank a
 * merely-good name hit — otherwise "DAA" surfaces every subject containing
 * the letters d, a and a in order, which is most of them.
 */
import { normalizeQuery, scoreText } from "@/lib/search-index";
import { CATALOG_SUBJECTS, SUBJECT_BRANCHES, type CatalogSubject } from "@/lib/subjects/catalog";
import type { PracticalLabType } from "@/lib/lab-types";

/**
 * A pickable subject. Catalog rows come from the bundled global catalog;
 * custom rows are the user's own, from their account when signed in or from
 * localStorage when not.
 */
export type SubjectOption = CatalogSubject & {
  source: "catalog" | "custom";
  /** Present only for custom subjects saved to an account. */
  id?: string;
};

export type SubjectGroup = {
  branchId: string;
  label: string;
  subjects: SubjectOption[];
};

/** The pseudo-branch custom subjects are displayed under, regardless of the
 *  branch they are stored against. A user does not think of their own
 *  addition as belonging to Civil Engineering; they think of it as theirs. */
export const CUSTOM_GROUP_ID = "__custom";
export const CUSTOM_GROUP_LABEL = "Your subjects";

export function catalogFor(labType: PracticalLabType): SubjectOption[] {
  return CATALOG_SUBJECTS.filter((s) => s.labType === labType).map((s) => ({
    ...s,
    source: "catalog" as const
  }));
}

export function branchesFor(labType: PracticalLabType) {
  return SUBJECT_BRANCHES.filter((b) => b.labType === labType).sort(
    (a, b) => a.sortOrder - b.sortOrder
  );
}

/**
 * Best score for one subject against a normalized needle.
 *
 * The multipliers are the whole design:
 *   1.35 on an exact abbreviation  — "DAA" is unambiguous, let it win outright
 *   1.00 on the name               — the baseline
 *   0.92 on an alias               — a real match, just not the canonical name
 *   0.55 on a non-exact abbreviation — "D" prefix-matching DAA is weak evidence
 *
 * Without the 1.35, an exact code loses to any subject whose *name* starts
 * with the same letters, which is exactly the case students hit most.
 */
export function scoreSubject(subject: SubjectOption, needle: string): number {
  if (!needle) return 0;

  let best = scoreText(subject.name, needle);

  if (subject.abbreviation) {
    const abbr = normalizeQuery(subject.abbreviation);
    const raw = scoreText(subject.abbreviation, needle);
    best = Math.max(best, abbr === needle ? raw * 1.35 : raw * 0.55);
  }

  for (const alias of subject.aliases) {
    best = Math.max(best, scoreText(alias, needle) * 0.92);
  }

  return best;
}

/**
 * Filters and ranks. An empty query returns everything, unranked, so the
 * picker opens as a browsable catalog rather than an empty box — the subject
 * a student wants is often one they would recognise but not spell.
 */
export function searchSubjects(options: SubjectOption[], rawQuery: string): SubjectOption[] {
  const needle = normalizeQuery(rawQuery);
  if (!needle) return options;

  return options
    .map((subject) => ({ subject, score: scoreSubject(subject, needle) }))
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score || a.subject.name.localeCompare(b.subject.name))
    .map((m) => m.subject);
}

/**
 * Groups results under their branch headers, preserving each branch's
 * configured order.
 *
 * Custom subjects lead, under their own heading: they are the shortest list,
 * the most specific to this user, and the ones they added precisely because
 * the catalog did not have them.
 *
 * Within a group, order follows `subjects` as given — so a ranked list stays
 * ranked and an unranked (empty-query) list stays alphabetical by virtue of
 * the catalog's own order.
 */
export function groupSubjects(
  subjects: SubjectOption[],
  labType: PracticalLabType,
  ranked = false
): SubjectGroup[] {
  if (ranked) return subjects.length ? [{ branchId: "__matches", label: "Matching subjects", subjects }] : [];
  const groups: SubjectGroup[] = [];

  const custom = subjects.filter((s) => s.source === "custom");
  if (custom.length) {
    groups.push({ branchId: CUSTOM_GROUP_ID, label: CUSTOM_GROUP_LABEL, subjects: custom });
  }

  for (const branch of branchesFor(labType)) {
    const rows = subjects.filter((s) => s.source === "catalog" && s.branchId === branch.id);
    if (rows.length) groups.push({ branchId: branch.id, label: branch.label, subjects: rows });
  }

  return groups;
}

/**
 * The flat, keyboard-navigable order — groups are a visual device, but arrow
 * keys must walk one continuous list or the highlight appears to skip.
 * Derived from the groups rather than from the input so the two can never
 * disagree about position, which is what makes aria-activedescendant correct.
 */
export function flattenGroups(groups: SubjectGroup[]): SubjectOption[] {
  return groups.flatMap((g) => g.subjects);
}

/** True when `name` already exists in `options`, case- and space-insensitively.
 *  Gates the "Add …" affordance, so a user is never offered the chance to
 *  create a duplicate of something already in the list. */
export function subjectExists(options: SubjectOption[], name: string): boolean {
  const needle = normalizeQuery(name);
  if (!needle) return true;
  return options.some(
    (s) =>
      normalizeQuery(s.name) === needle ||
      (s.abbreviation ? normalizeQuery(s.abbreviation) === needle : false)
  );
}
