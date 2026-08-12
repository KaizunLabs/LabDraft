import { UnderlinedInput, UnderlinedSelect } from "@/components/ui/UnderlinedField";
import { saveSettingsAction } from "@/lib/dashboard/settings-actions";
import type { UserSettings } from "@/lib/dashboard/settings";

/**
 * The settings form — grouped sections of underlined fields.
 *
 * A Server Component bound to a Server Action, matching the library's row
 * actions: no client JavaScript, works with JS disabled, and the whole page
 * stays at ~0 kB of route JS.
 *
 * `defaultValue` rather than `value`: these are uncontrolled inputs submitted
 * by the form, so there is no state to hold and no reason to make this a
 * client component.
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
        <h2 className="font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-rdLabel">
          {title}
        </h2>
      </div>
      {description && (
        <p className="mt-3 text-ld12 leading-relaxed text-ld-rdFaint">{description}</p>
      )}
      <div className="mt-6 grid gap-7">{children}</div>
    </section>
  );
}

export default function SettingsForm({
  settings,
  email
}: {
  settings: UserSettings;
  email: string | null;
}) {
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
          disabled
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
          maxLength={200}
          placeholder="e.g. Indian Institute of Technology Bombay"
        />
        <UnderlinedInput
          id="settings-roll"
          label="Roll number"
          name="rollNumber"
          defaultValue={settings.rollNumber}
          maxLength={200}
          placeholder="e.g. 21CS10042"
        />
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
        >
          <option value="">Match device</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </UnderlinedSelect>
      </Group>

      <div className="flex items-center gap-6 border-t border-ld-border pt-8">
        {/* Not the Button primitive: that is a client component, and this page
            is deliberately server-only. Same treatment, via the shared
            classes. */}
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
