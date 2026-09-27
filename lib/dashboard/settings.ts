import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_TERMINAL_OS,
  isTerminalOs,
  type TerminalOs
} from "@/lib/ai-types";

/**
 * Read side of /dashboard/settings.
 *
 * Every column here already exists — user_settings was created by the auth
 * restore (migration 20260727120200). No schema change was needed for this
 * page, and none was made.
 *
 * The row is created by the signup trigger, so a signed-in user always has
 * one. A missing row is still handled rather than assumed: an account created
 * before that trigger existed, or a failed insert, must render an empty form
 * rather than an error.
 */
export type UserSettings = {
  institutionName: string;
  rollNumber: string;
  /** null = follow the device/system preference, which is the default. */
  theme: "light" | "dark" | null;
  /** Default chrome used for generated terminal figures and exported screenshots. */
  terminalOs: TerminalOs;
  /** Storage object path. Read-only here — see the note in the page. */
  institutionLogoPath: string | null;
};

export const EMPTY_SETTINGS: UserSettings = {
  institutionName: "",
  rollNumber: "",
  theme: null,
  terminalOs: DEFAULT_TERMINAL_OS,
  institutionLogoPath: null
};

export function readTerminalOsSetting(preferences: unknown): TerminalOs {
  if (!preferences || typeof preferences !== "object" || Array.isArray(preferences)) {
    return DEFAULT_TERMINAL_OS;
  }

  const terminalOs = (preferences as Record<string, unknown>).terminalOs;
  return isTerminalOs(terminalOs) ? terminalOs : DEFAULT_TERMINAL_OS;
}

export async function getUserSettings(
  supabase: SupabaseClient,
  userId: string
): Promise<{ settings: UserSettings; degraded: boolean }> {
  try {
    const { data, error } = await supabase
      .from("user_settings")
      .select("institution_name, roll_number, theme, preferences, institution_logo_path")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) throw error;
    if (!data) return { settings: EMPTY_SETTINGS, degraded: false };

    const row = data as {
      institution_name: string | null;
      roll_number: string | null;
      theme: string | null;
      preferences: unknown;
      institution_logo_path: string | null;
    };

    return {
      settings: {
        institutionName: row.institution_name ?? "",
        rollNumber: row.roll_number ?? "",
        // The column has a CHECK constraint for exactly these two, but the
        // value is still narrowed here rather than cast — a row written before
        // the constraint, or by a future migration, must not become an
        // impossible union member.
        theme: row.theme === "light" || row.theme === "dark" ? row.theme : null,
        terminalOs: readTerminalOsSetting(row.preferences),
        institutionLogoPath: row.institution_logo_path
      },
      degraded: false
    };
  } catch (err) {
    // Same contract as getDashboardSummary: a read failure degrades to an
    // empty form with a notice, it does not fail the page.
    console.error("[LabDraft Settings] load failed:", err);
    return { settings: EMPTY_SETTINGS, degraded: true };
  }
}
