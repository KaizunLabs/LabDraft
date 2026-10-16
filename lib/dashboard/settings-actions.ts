"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { guardAction } from "@/lib/auth/guard";
import { safeRedirectPath } from "@/lib/supabase/safe-redirect";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getOptionalUser } from "@/lib/supabase/session";
import { DEFAULT_TERMINAL_OS, isTerminalOs } from "@/lib/ai-types";

/**
 * Write side of /dashboard/settings.
 *
 * Same shape as lib/dashboard/actions.ts — a Server Action bound to a plain
 * <form>, so the page works with JavaScript disabled, and failures redirect
 * back with the message in a query parameter rather than needing a client
 * component to render them.
 *
 * Authorization is guardAction() plus RLS. The update is scoped by user_id in
 * the query AND by the user_settings_update_own policy, so a forged user_id in
 * the form body cannot write another user's row — the policy's USING and WITH
 * CHECK both compare against auth.uid().
 */
export type SettingsResult = { ok: true } | { ok: false; error: string };

/** Matches the user_settings_theme_check constraint. */
const THEMES = new Set(["light", "dark"]);

/** Generous, but bounded — these are form fields, not documents. */
const MAX_TEXT = 200;

function readText(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "")
    .trim()
    .slice(0, MAX_TEXT);
}

export async function saveSettingsAction(formData: FormData): Promise<void> {
  const result = await doSaveSettings(formData);
  if (result.ok) {
    // Success is signalled in the URL too, so the page can confirm the save
    // without client state. Same round-trip as the failure path.
    const back = safeRedirectPath(
      String(formData.get("returnTo") ?? ""),
      "/dashboard/settings"
    );
    const url = new URL(back, "http://localhost");
    url.searchParams.set("saved", "1");
    const rawTheme = String(formData.get("theme") ?? "");
    url.searchParams.set("theme", THEMES.has(rawTheme) ? rawTheme : "system");
    redirect(`${url.pathname}${url.search}`);
  }

  const back = safeRedirectPath(
    String(formData.get("returnTo") ?? ""),
    "/dashboard/settings"
  );
  // Resolved against a throwaway origin purely to split path from query; only
  // the relative portion is ever used.
  const url = new URL(back, "http://localhost");
  url.searchParams.set("error", result.error);
  redirect(`${url.pathname}${url.search}`);
}

/** A Supabase write error, narrowed to the fields we act on. */
type WriteError = { code?: string; message?: string; details?: string | null; hint?: string | null };

/**
 * Maps a database write error to an honest, specific user-facing message.
 *
 * The old code collapsed every failure into one generic string, which hid the
 * actual cause (in production this was a foreign-key violation — see
 * ensureProfileRow) and left the user with nothing to act on. Known causes now
 * get specific wording; anything else carries its SQLSTATE so a support report
 * is diagnosable instead of "it just says try again".
 */
function settingsErrorMessage(error: WriteError): string {
  switch (error.code) {
    case "23503":
      // FK violation: the profiles row user_settings.user_id references is
      // missing and could not be backfilled (admin client not configured).
      return "Your account isn't fully set up yet, so settings can't be saved. Please sign out and back in, then try again.";
    case "42501":
      return "You don't have permission to save these settings. Please sign out and back in, then try again.";
    case "23514":
      return "One of those values wasn't accepted. Please check them and try again.";
    default:
      return `Couldn't save your settings${error.code ? ` (error ${error.code})` : ""}. Please try again.`;
  }
}

/**
 * Backfills the caller's profiles row when it is missing.
 *
 * user_settings.user_id is a foreign key onto profiles(id). A user whose
 * signup raced or predated the on_auth_user_created trigger has no profiles
 * row, so the settings upsert below fails with a 23503 foreign-key violation —
 * observed in production, and the same missing row that blanks the dashboard's
 * account panel (see lib/dashboard/summary.ts). profiles is created by the
 * trigger and has NO insert policy for `authenticated` by design, so the row
 * can only be created with the service-role client. Idempotent (ON CONFLICT DO
 * NOTHING) so it never touches an existing profile's role or created_at.
 *
 * Returns true only when the row is now guaranteed to exist, so the caller
 * knows whether retrying the write is worthwhile.
 */
async function ensureProfileRow(userId: string): Promise<boolean> {
  if (!isAdminClientConfigured()) return false;
  try {
    const user = await getOptionalUser();
    const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
    const fullName =
      (meta.full_name as string) || (meta.name as string) || (meta.user_name as string) || null;

    const admin = createAdminClient();
    const { error } = await admin.from("profiles").upsert(
      {
        id: userId,
        email: user?.email ?? null,
        full_name: fullName,
        provider: (user?.app_metadata?.provider as string | undefined) ?? null
      },
      { onConflict: "id", ignoreDuplicates: true }
    );
    if (error) {
      console.error("[LabDraft Settings] profile backfill failed:", error);
      return false;
    }
    return true;
  } catch (err) {
    console.error("[LabDraft Settings] profile backfill threw:", err);
    return false;
  }
}

async function doSaveSettings(formData: FormData): Promise<SettingsResult> {
  const auth = await guardAction({ requireAuth: true });
  if (!auth.ok) return { ok: false, error: auth.error };

  const userId = auth.viewer.userId;
  if (!userId) return { ok: false, error: "Please sign in to continue." };

  const rawTheme = String(formData.get("theme") ?? "");
  // "" means "follow the system", which is stored as NULL rather than as a
  // third string — the CHECK constraint only permits light/dark/null.
  const theme = THEMES.has(rawTheme) ? rawTheme : null;
  const rawTerminalOs = String(formData.get("terminalOs") ?? "");
  const terminalOs = isTerminalOs(rawTerminalOs) ? rawTerminalOs : DEFAULT_TERMINAL_OS;

  try {
    const supabase = await createClient();
    const { data: current, error: readError } = await supabase
      .from("user_settings")
      .select("preferences")
      .eq("user_id", userId)
      .maybeSingle();

    if (readError) {
      console.error("[LabDraft Settings] preference load failed:", {
        code: readError.code,
        message: readError.message
      });
      return { ok: false, error: settingsErrorMessage(readError) };
    }

    const existingPreferences =
      current?.preferences &&
      typeof current.preferences === "object" &&
      !Array.isArray(current.preferences)
        ? (current.preferences as Record<string, unknown>)
        : {};

    const row = {
      user_id: userId,
      institution_name: readText(formData, "institutionName") || null,
      roll_number: readText(formData, "rollNumber") || null,
      theme,
      preferences: { ...existingPreferences, terminalOs },
      updated_at: new Date().toISOString()
    };

    let { error } = await supabase.from("user_settings").upsert(row, { onConflict: "user_id" });

    // 23503 = the profiles row the FK points at is missing. Backfill it and
    // retry once; this is the real production cause, not something the user
    // can act on themselves.
    if (error?.code === "23503" && (await ensureProfileRow(userId))) {
      ({ error } = await supabase.from("user_settings").upsert(row, { onConflict: "user_id" }));
    }

    if (error) {
      console.error("[LabDraft Settings] save failed:", {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint
      });
      return { ok: false, error: settingsErrorMessage(error) };
    }
  } catch (err) {
    console.error("[LabDraft Settings] save threw:", err);
    return { ok: false, error: "Couldn't save your settings. Please try again." };
  }

  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard");
  return { ok: true };
}
