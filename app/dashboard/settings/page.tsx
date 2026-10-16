import type { Metadata } from "next";
import { redirect } from "next/navigation";

import Eyebrow from "@/components/ui/Eyebrow";
import ButtonLink from "@/components/ui/ButtonLink";
import SettingsForm from "@/components/dashboard/SettingsForm";
import { canViewHistory } from "@/lib/auth/capabilities";
import { getViewer } from "@/lib/auth/viewer";
import { getUserSettings } from "@/lib/dashboard/settings";
import { createClient } from "@/lib/supabase/server";
import { getOptionalUser } from "@/lib/supabase/session";

/**
 * /dashboard/settings — the sidebar link that used to 404.
 *
 * Server Component with the same authorization shape as the rest of
 * /dashboard/**: getViewer() then canViewHistory(), redirecting signed-out
 * visitors to login with `next` preserved. RLS is the real control underneath;
 * these checks exist so a signed-out visitor gets a redirect rather than an
 * empty form.
 *
 * Scope note: every field here already existed somewhere with no persistent
 * home — institution name and roll number live in localStorage via
 * lib/branding.ts, theme lives in localStorage via ThemeToggle. Nothing new is
 * invented. The columns backing them were created by the auth restore
 * (user_settings, migration 20260727120200), so this page needed no schema
 * change.
 */

export const metadata: Metadata = {
  title: "Settings",
  robots: { index: false, follow: false, nocache: true }
};

// getViewer reads cookies.
export const dynamic = "force-dynamic";

export default async function SettingsPage({
  searchParams: searchParamsPromise
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const searchParams = await searchParamsPromise;
  const viewer = await getViewer();

  if (!viewer.userId) {
    redirect("/auth/login?next=%2Fdashboard%2Fsettings");
  }
  if (!canViewHistory(viewer).allowed) {
    redirect("/");
  }

  const supabase = await createClient();
  const { settings, degraded } = await getUserSettings(supabase, viewer.userId);

  // Email is identity, not a preference — shown read-only. Changing it means
  // re-verifying an address, which is an auth flow, not a settings field.
  //
  // Read from the live session (auth.users, via getOptionalUser), not from
  // the profiles.email column: profiles.email is a denormalised copy written
  // once by the signup trigger and never reconciled afterwards (see
  // supabase/migrations/20260727120100_profiles.sql's own comment — "auth.users
  // remains the source of truth"). If that first write ever captured a stale
  // or missing value, profiles.email stays wrong forever with no self-healing
  // path. The session's User object has no such gap — it reflects auth.users
  // as of this request.
  const authUser = await getOptionalUser();
  const email = authUser?.email ?? null;

  const saved = searchParams.saved === "1";
  const error = typeof searchParams.error === "string" ? searchParams.error : null;

  return (
    <main className="page-fade-in mx-auto w-full max-w-3xl px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div className="min-w-0">
          <Eyebrow>Settings</Eyebrow>
          <h1 className="mt-3 font-display text-ldTitle font-bold text-ld-text">
            Your preferences
          </h1>
          <p className="mt-3 text-ld13 leading-relaxed text-ld-text2">
            Details that appear on exported manuals, and how LabDraft looks.
          </p>
        </div>
        <ButtonLink variant="secondary" href="/dashboard" className="shrink-0">
          ← Back to dashboard
        </ButtonLink>
      </div>

      {degraded && (
        <p
          role="status"
          className="mt-6 rounded-ldSm border border-ld-border bg-ld-elevated px-3 py-2.5 text-ld12 leading-relaxed text-ld-text2"
        >
          Your saved settings couldn&apos;t be loaded just now. The form below is showing
          defaults — saving it will overwrite what&apos;s stored.
        </p>
      )}

      {saved && !error && (
        <p
          role="status"
          className="mt-6 rounded-ldSm border border-ld-success/30 bg-ld-success/10 px-3 py-2.5 text-ld12 text-ld-success"
        >
          Settings saved.
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="mt-6 rounded-ldSm border border-ld-danger/30 bg-ld-danger/10 px-3 py-2.5 text-ld12 text-ld-danger"
        >
          {error}
        </p>
      )}

      <SettingsForm settings={settings} email={email} syncBrowserPreferences={!degraded} />
    </main>
  );
}
