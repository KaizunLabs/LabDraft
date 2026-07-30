import type { ActivityEntry } from "@/lib/dashboard/summary";

/**
 * Recent account activity, read from `audit_logs`.
 *
 * The rows come from the same append-only table the security audit uses — a
 * user can read their own trail under `audit_logs_select_own` and nobody
 * else's. Surfacing it is a transparency feature: an unexpected "Signed in"
 * from a device the user does not recognise is the earliest signal they will
 * get that something is wrong.
 *
 * Server Component, no JavaScript.
 *
 * Event names are mapped through a fixed table rather than prettified from
 * the raw string. An unrecognised event renders as a neutral fallback instead
 * of leaking an internal identifier into the UI.
 */

const EVENT_LABELS: Record<string, string> = {
  login: "Signed in",
  logout: "Signed out",
  login_failed: "Failed sign-in attempt",
  password_reset_requested: "Password reset requested",
  password_reset_completed: "Password reset completed",
  practical_saved: "Saved a practical",
  practical_deleted: "Deleted a practical",
  practical_restored: "Restored a practical",
  practical_favorited: "Added a favourite",
  practical_unfavorited: "Removed a favourite",
  revision_restored: "Restored an earlier revision",
  export_pdf: "Exported a PDF",
  export_docx: "Exported a DOCX",
  role_changed: "Account role changed",
  subscription_created: "Subscription started",
  subscription_updated: "Subscription updated",
  subscription_canceled: "Subscription cancelled"
};

/** Events worth drawing the eye to. */
const NOTABLE = new Set(["login_failed", "role_changed", "practical_deleted"]);

function formatWhen(value: string): string {
  // Fixed locale + UTC: a server-rendered timestamp that disagrees with the
  // client's locale is a hydration mismatch.
  return new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC"
  });
}

export default function ActivityFeed({ entries }: { entries: ActivityEntry[] }) {
  if (entries.length === 0) {
    return (
      <p className="py-6 text-center text-xs leading-relaxed text-ld-text2">
        No account activity recorded yet.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-current/10">
      {entries.map((entry) => (
        <li key={entry.id} className="flex items-baseline justify-between gap-4 py-2.5">
          <span
            className={`text-sm ${
              NOTABLE.has(entry.event) ? "font-medium text-amber-600 dark:text-amber-400" : "text-ld-text"
            }`}
          >
            {EVENT_LABELS[entry.event] ?? "Account activity"}
          </span>
          <span className="shrink-0 text-xs tabular-nums text-ld-text2">
            {formatWhen(entry.created_at)}
          </span>
        </li>
      ))}
    </ul>
  );
}
