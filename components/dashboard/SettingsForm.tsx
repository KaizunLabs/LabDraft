"use client";

import { useEffect } from "react";
import { UnderlinedInput, UnderlinedSelect } from "@/components/ui/UnderlinedField";
import { THEME_KEY } from "@/components/ThemeToggle";
import { loadBranding, mergeAccountBranding, saveBranding } from "@/lib/branding";
import { saveSettingsAction } from "@/lib/dashboard/settings-actions";
import type { UserSettings } from "@/lib/dashboard/settings";
import { saveTerminalOsPreference } from "@/lib/terminal-os-preference";

/**
 * The settings form — grouped sections of underlined fields.
 *
 * Bound to a Server Action for persistence. The small client effect bridges
 * account settings into the browser-side theme and export preferences used by
 * the existing generator without moving credentials or database writes into
 * client code.
 *
 * `defaultValue` rather than `value` keeps the fields uncontrolled; client
 * state is only used for syncing saved preferences after the server render.
 */
function Group({
  title,
  description,
  children
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0">
      <div className="border-b border-ld-border pb-2">
        <h2 className="font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-text2">
          {title}
        </h2>
      </div>
      {description && (
        <p className="mt-3 text-ld12 leading-relaxed text-ld-text2">{description}</p>
      )}
      <div className="mt-6 grid gap-7">{children}</div>
    </section>
  );
}

export default function SettingsForm({
  settings,
  email,
  syncBrowserPreferences = true
}: {
  settings: UserSettings;
  email: string | null;
  /** False when the server read degraded to defaults; avoids wiping valid local export settings. */
  syncBrowserPreferences?: boolean;
}) {
  useEffect(() => {
    if (!syncBrowserPreferences) return;

    // Export controls predate signed-in settings and still read localStorage.
    // Keep logo/front-matter choices, but make the saved account values the
    // source of truth for institution and roll/enrolment number.
    const branding = loadBranding();
    saveBranding(mergeAccountBranding(branding, settings.institutionName, settings.rollNumber));
    saveTerminalOsPreference(settings.terminalOs);

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => {
      const theme = settings.theme ?? (media.matches ? "dark" : "light");
      document.documentElement.dataset.theme = theme;
    };

    try {
      if (settings.theme) localStorage.setItem(THEME_KEY, settings.theme);
      else localStorage.removeItem(THEME_KEY);
    } catch {
      // Storage may be unavailable; the visual preference still applies now.
    }
    applyTheme();

    if (settings.theme) return;
    media.addEventListener("change", applyTheme);
    return () => media.removeEventListener("change", applyTheme);
  }, [
    settings.institutionName,
    settings.rollNumber,
    settings.terminalOs,
    settings.theme,
    syncBrowserPreferences
  ]);

  return (
    <form action={saveSettingsAction} className="mt-10 grid gap-12">
      {/* Where a failed or successful save returns to. Validated by
          safeRedirectPath before it is ever redirected to. */}
      <input type="hidden" name="returnTo" value="/dashboard/settings" />

      <Group
        title="Account"
        description="Your sign-in identity. Changing your email means re-verifying it, so it is handled by the sign-in flow rather than here."
      >
        <UnderlinedInput
          id="settings-email"
          label="Email"
          type="email"
          defaultValue={email ?? ""}
          readOnly
          highContrast
          hint={email ? undefined : "Your sign-in provider didn't share an email address with LabDraft."}
        />
      </Group>

      <Group
        title="Branding"
        description="Printed on the cover and header of every manual you export."
      >
        <UnderlinedInput
          id="settings-institution"
          label="Institution name"
          name="institutionName"
          defaultValue={settings.institutionName}
          highContrast
          maxLength={200}
          placeholder="e.g. Indian Institute of Technology Bombay"
        />
        <UnderlinedInput
          id="settings-roll"
          label="Roll number"
          name="rollNumber"
          defaultValue={settings.rollNumber}
          highContrast
          maxLength={200}
          placeholder="e.g. 21CS10042"
        />
      </Group>

      <Group
        title="Export output"
        description="Sets the default window style for terminal figures in previews, PDFs, and Word exports. You can still override it for an individual manual."
      >
        <UnderlinedSelect
          id="settings-terminal-os"
          label="Terminal figure style"
          name="terminalOs"
          defaultValue={settings.terminalOs}
          highContrast
        >
          <option value="windows">Windows / PowerShell</option>
          <option value="mac">macOS / MacBook</option>
        </UnderlinedSelect>
      </Group>

      <Group
        title="Appearance"
        description="Applies when you are signed in. Leave on “Match device” to follow your system setting."
      >
        <UnderlinedSelect
          id="settings-theme"
          label="Theme"
          name="theme"
          defaultValue={settings.theme ?? ""}
          highContrast
        >
          <option value="">Match device</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </UnderlinedSelect>
      </Group>

      <div className="flex items-center gap-6 border-t border-ld-border pt-8">
        {/* Same treatment as the shared primary button, while retaining a
            native submit control for the Server Action form. */}
        <button
          type="submit"
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-ldSm bg-ld-accent px-5 py-2.5 text-ld13 font-medium text-ld-onAccent transition-colors hover:bg-ld-warm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ld-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ld-bg"
        >
          Save changes
          <span aria-hidden="true" className="translate-y-px">
            →
          </span>
        </button>
      </div>
    </form>
  );
}
