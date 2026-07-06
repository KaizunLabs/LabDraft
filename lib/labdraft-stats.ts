export const PRACTICALS_KEY = "labdraft_practicals";
export const SESSIONS_KEY = "labdraft_sessions";
export const SESSION_TRACKED_KEY = "labdraft_session_tracked";

export function getPracticalsCount(): number {
  if (typeof window === "undefined") return 0;
  const raw = localStorage.getItem(PRACTICALS_KEY);
  const n = parseInt(raw ?? "0", 10);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export function incrementPracticals(by = 1): number {
  if (typeof window === "undefined") return 0;
  const next = getPracticalsCount() + by;
  localStorage.setItem(PRACTICALS_KEY, String(next));
  return next;
}

export function getSessionsCount(): number {
  if (typeof window === "undefined") return 0;
  const raw = localStorage.getItem(SESSIONS_KEY);
  const n = parseInt(raw ?? "0", 10);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/** Increment once per browser session on first visit. */
export function trackSession(): number {
  if (typeof window === "undefined") return 0;
  if (sessionStorage.getItem(SESSION_TRACKED_KEY)) {
    return getSessionsCount();
  }
  sessionStorage.setItem(SESSION_TRACKED_KEY, "1");
  const next = getSessionsCount() + 1;
  localStorage.setItem(SESSIONS_KEY, String(next));
  return next;
}

export function formatStatNumber(value: number): string {
  if (value >= 1_000_000) {
    const m = value / 1_000_000;
    return `${m >= 10 ? Math.floor(m) : m.toFixed(1).replace(/\.0$/, "")}M+`;
  }
  if (value >= 1000) {
    const k = value / 1000;
    return `${k >= 10 ? Math.floor(k) : k.toFixed(1).replace(/\.0$/, "")}K+`;
  }
  return String(Math.round(value));
}

export function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}
