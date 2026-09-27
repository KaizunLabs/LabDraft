import {
  DEFAULT_TERMINAL_OS,
  isTerminalOs,
  type TerminalOs
} from "@/lib/ai-types";

export const TERMINAL_OS_PREFERENCE_KEY = "labdraft_terminal_os";

/** Reads the account's locally-synced terminal figure preference safely. */
export function loadTerminalOsPreference(): TerminalOs {
  if (typeof window === "undefined") return DEFAULT_TERMINAL_OS;

  try {
    const value = localStorage.getItem(TERMINAL_OS_PREFERENCE_KEY);
    return isTerminalOs(value) ? value : DEFAULT_TERMINAL_OS;
  } catch {
    return DEFAULT_TERMINAL_OS;
  }
}

/** Best-effort browser persistence; the database remains the signed-in source of truth. */
export function saveTerminalOsPreference(terminalOs: TerminalOs): boolean {
  try {
    localStorage.setItem(TERMINAL_OS_PREFERENCE_KEY, terminalOs);
    return true;
  } catch {
    return false;
  }
}
