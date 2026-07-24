/**
 * Recent global-search selections, stored per browser.
 *
 * Deliberately stores result IDs, never the raw text the user typed: an ID
 * resolves through `findEntry` to the current title/description/href, so a
 * renamed subject or a changed deep link can never leave a stale row in the
 * palette. Anything that no longer resolves is simply dropped on read.
 *
 * localStorage matches every other piece of LabDraft browser state (theme,
 * branding, section prefs) — nothing here is sent anywhere.
 */
const STORAGE_KEY = "labdraft_recent_searches";
export const MAX_RECENT_SEARCHES = 5;

function readRaw(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === "string").slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

export function loadRecentSearches(): string[] {
  return readRaw();
}

/** Moves `id` to the front, de-duplicating and capping the list. */
export function pushRecentSearch(id: string): string[] {
  const next = [id, ...readRaw().filter((existing) => existing !== id)].slice(0, MAX_RECENT_SEARCHES);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Private mode / quota — recents are a convenience, never a hard failure.
    }
  }
  return next;
}

export function clearRecentSearches(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignored — see pushRecentSearch
  }
}
