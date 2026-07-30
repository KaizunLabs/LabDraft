import type { Viewer } from "@/lib/auth/capabilities";
import { isPremium } from "@/lib/auth/capabilities";
import type { DashboardSummary } from "@/lib/dashboard/summary";

/**
 * Account status: tier, email verification, sign-in method, member since.
 *
 * Server Component, no JavaScript.
 *
 * Reads the tier from the {@link Viewer} the page already resolved — it never
 * compares `role` itself. That is the centralized-capability rule applied to
 * presentation as well as enforcement (requirement 8): a component that
 * branched on `role === "premium"` would be a second, drifting copy of the
 * policy, even though it only decides what a badge says.
 */

const TIER_LABELS: Record<string, string> = {
  guest: "Guest",
  student: "Free",
  premium: "Premium",
  admin: "Staff"
};

const PROVIDER_LABELS: Record<string, string> = {
  google: "Google",
  github: "GitHub",
  email: "Email & password"
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <span className="text-xs uppercase tracking-widest text-ld-text2">{label}</span>
      <span className="text-sm text-ld-text">{children}</span>
    </div>
  );
}

export default function AccountSummary({
  viewer,
  profile
}: {
  viewer: Viewer;
  profile: DashboardSummary["profile"];
}) {
  const premium = isPremium(viewer);

  return (
    <div className="divide-y divide-current/10">
      <Row label="Plan">
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
            premium
              ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
              : "bg-current/10 text-ld-text"
          }`}
        >
          {TIER_LABELS[viewer.tier] ?? viewer.tier}
        </span>
      </Row>

      <Row label="Email">
        <span className="flex items-center gap-2">
          <span className="max-w-[18ch] truncate">{profile.email ?? "—"}</span>
          {viewer.emailVerified ? (
            <span
              className="text-emerald-600 dark:text-emerald-400"
              title="Verified"
              aria-label="Email verified"
            >
              ✓
            </span>
          ) : (
            // Surfaced rather than hidden: an unverified address silently
            // blocks saving, and a user who does not know that just sees a
            // feature that "doesn't work".
            <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
              Unverified
            </span>
          )}
        </span>
      </Row>

      <Row label="Sign-in">
        {profile.provider ? PROVIDER_LABELS[profile.provider] ?? profile.provider : "—"}
      </Row>

      <Row label="Member since">
        {profile.memberSince
          ? new Date(profile.memberSince).toLocaleDateString("en-GB", {
              month: "long",
              year: "numeric",
              timeZone: "UTC"
            })
          : "—"}
      </Row>
    </div>
  );
}
