/**
 * Custom subjects for a browser with no account.
 *
 * The generator has never required signing in, and adding a subject must not
 * be the thing that changes that. So a signed-out user's additions live here,
 * in localStorage, exactly like theme, branding and section preferences
 * already do — nothing is sent anywhere.
 *
 * Signed-in users get the same feature backed by public.subjects instead, so
 * their subjects follow them across devices. This module is the anonymous
 * half of that pair and knows nothing about the other; the picker is what
 * decides which store it is reading.
 *
 * Stored as full records rather than bare names because the picker groups and
 * ranks on branch and abbreviation, and a name alone could not be rendered
 * into the same row shape as a catalog subject.
 */
import type { PracticalLabType } from "@/lib/lab-types";
import type { SubjectOption } from "@/lib/subjects/search";

const STORAGE_KEY = "labdraft_custom_subjects";

/** A generous ceiling. High enough that no real student hits it, low enough
 *  that a script cannot quietly fill the origin's quota. */
export const MAX_CUSTOM_SUBJECTS = 100;

export const MAX_CUSTOM_SUBJECT_LENGTH = 100;

type StoredSubject = {
  labType: PracticalLabType;
  branchId: string;
  name: string;
};

/**
 * Where a custom subject is filed when the user has not been asked.
 *
 * Adding a subject is one keystroke, and interrupting that to ask "which
 * branch?" would make the escape hatch more work than the free-text field it
 * replaced. The branch is therefore an implementation detail the user never
 * sees: custom subjects render under "Your subjects", not under a branch —
 * see groupSubjects in lib/subjects/search.ts.
 */
const DEFAULT_BRANCH: Record<PracticalLabType, string> = {
  programming: "computer-science",
  general: "mathematics-statistics"
};

function readRaw(): StoredSubject[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (row): row is StoredSubject =>
          typeof row === "object" &&
          row !== null &&
          typeof (row as StoredSubject).name === "string" &&
          typeof (row as StoredSubject).branchId === "string" &&
          ((row as StoredSubject).labType === "programming" ||
            (row as StoredSubject).labType === "general")
      )
      .slice(0, MAX_CUSTOM_SUBJECTS);
  } catch {
    return [];
  }
}

function write(rows: StoredSubject[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rows.slice(0, MAX_CUSTOM_SUBJECTS)));
  } catch {
    // Private mode / quota. A custom subject is a convenience; failing to
    // persist it must not break the generation the user is in the middle of.
  }
}

/** This browser's custom subjects for one generator, as pickable options. */
export function loadLocalSubjects(labType: PracticalLabType): SubjectOption[] {
  return readRaw()
    .filter((row) => row.labType === labType)
    .map((row) => ({
      source: "custom" as const,
      labType: row.labType,
      branchId: row.branchId,
      name: row.name,
      abbreviation: null,
      aliases: []
    }));
}

/**
 * Adds `name` for this browser and returns the updated list for `labType`.
 * De-duplicates case-insensitively, so re-adding something is a no-op rather
 * than a second identical row.
 */
export function addLocalSubject(labType: PracticalLabType, name: string): SubjectOption[] {
  const trimmed = name.trim().slice(0, MAX_CUSTOM_SUBJECT_LENGTH);
  if (!trimmed) return loadLocalSubjects(labType);

  const rows = readRaw();
  const exists = rows.some(
    (row) => row.labType === labType && row.name.toLowerCase() === trimmed.toLowerCase()
  );
  if (!exists) {
    rows.unshift({ labType, branchId: DEFAULT_BRANCH[labType], name: trimmed });
    write(rows);
  }
  return loadLocalSubjects(labType);
}

export function removeLocalSubject(labType: PracticalLabType, name: string): SubjectOption[] {
  const needle = name.trim().toLowerCase();
  write(
    readRaw().filter((row) => !(row.labType === labType && row.name.toLowerCase() === needle))
  );
  return loadLocalSubjects(labType);
}
