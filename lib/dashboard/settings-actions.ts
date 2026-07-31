"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { guardAction } from "@/lib/auth/guard";
import { safeRedirectPath } from "@/lib/supabase/safe-redirect";
import { createClient } from "@/lib/supabase/server";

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

async function doSaveSettings(formData: FormData): Promise<SettingsResult> {
  const auth = await guardAction({ requireAuth: true });
  if (!auth.ok) return { ok: false, error: auth.error };

  const userId = auth.viewer.userId;
  if (!userId) return { ok: false, error: "Please sign in to continue." };

  const rawTheme = String(formData.get("theme") ?? "");
  // "" means "follow the system", which is stored as NULL rather than as a
  // third string — the CHECK constraint only permits light/dark/null.
  const theme = THEMES.has(rawTheme) ? rawTheme : null;

  try {
    const supabase = createClient();
    const { error } = await supabase
      .from("user_settings")
      .upsert(
        {
          user_id: userId,
          institution_name: readText(formData, "institutionName") || null,
          roll_number: readText(formData, "rollNumber") || null,
          theme,
          updated_at: new Date().toISOString()
        },
        { onConflict: "user_id" }
      );

    if (error) throw error;
  } catch (err) {
    console.error("[LabDraft Settings] save failed:", err);
    return { ok: false, error: "Couldn't save your settings. Please try again." };
  }

  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard");
  return { ok: true };
}
