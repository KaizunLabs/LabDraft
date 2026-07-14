import { OPTIONAL_SECTIONS, type PracticalSection } from "@/lib/ai-types";

const KEY = "labdraft_sections";

/** Last-used optional-section selection (excludes the always-on "aim"). */
export function loadSectionPrefs(): PracticalSection[] {
  if (typeof window === "undefined") return [...OPTIONAL_SECTIONS];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [...OPTIONAL_SECTIONS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...OPTIONAL_SECTIONS];
    const valid = OPTIONAL_SECTIONS.filter((s) => parsed.includes(s));
    return valid;
  } catch {
    return [...OPTIONAL_SECTIONS];
  }
}

export function saveSectionPrefs(sections: PracticalSection[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(sections));
  } catch {
    // best-effort
  }
}

/** Builds the full sections payload for the API: always includes "aim". */
export function toRequestSections(optional: PracticalSection[]): PracticalSection[] {
  return ["aim", ...OPTIONAL_SECTIONS.filter((s) => optional.includes(s))];
}
