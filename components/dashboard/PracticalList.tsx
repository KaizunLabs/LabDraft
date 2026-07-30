import Link from "next/link";

import type { PracticalSummary } from "@/lib/dashboard/summary";

/**
 * A short list of practicals — used for both "Recent" and "Favorites".
 *
 * Server Component: no JavaScript, and no data fetching of its own. It
 * receives already-fetched summaries from the page, which is what keeps the
 * dashboard to a single concurrent round of queries instead of a waterfall.
 *
 * Renders metadata only — title, subject, language, version. The practical's
 * content is never loaded here (requirement 5/6); following a link fetches it
 * from /api/v1/practicals/[id]/current, so opening one costs one request and
 * listing twenty costs none.
 */

const LAB_TYPE_LABELS: Record<string, string> = {
  programming: "Programming",
  general: "General",
  code_studio: "Code Studio"
};

function formatDate(value: string): string {
  // Fixed locale and UTC so the server-rendered string cannot disagree with
  // what a client would produce — a mismatch here is a hydration error.
  return new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  });
}

export default function PracticalList({
  items,
  emptyTitle,
  emptyHint,
  emptyAction
}: {
  items: PracticalSummary[];
  emptyTitle: string;
  emptyHint: string;
  emptyAction?: { href: string; label: string };
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-current/15 px-5 py-8 text-center">
        <p className="text-sm font-medium text-ld-text">{emptyTitle}</p>
        <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-ld-text2">{emptyHint}</p>
        {emptyAction && (
          <Link href={emptyAction.href} className="btn-ld-ghost mt-4 inline-flex">
            {emptyAction.label}
          </Link>
        )}
      </div>
    );
  }

  return (
    <ul className="divide-y divide-current/10">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            href={`/dashboard/practicals/${item.lineage_id}`}
            className="flex items-start justify-between gap-4 py-3 transition-opacity hover:opacity-70"
          >
            <span className="min-w-0">
              <span className="flex items-center gap-2">
                <span className="truncate text-sm font-medium text-ld-text">{item.title}</span>
                {item.is_favorite && (
                  <span aria-label="Favourite" title="Favourite" className="shrink-0 text-amber-500">
                    ★
                  </span>
                )}
              </span>
              <span className="mt-0.5 block truncate text-xs text-ld-text2">
                {[
                  LAB_TYPE_LABELS[item.lab_type] ?? item.lab_type,
                  item.subject,
                  item.language
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>

            <span className="shrink-0 text-right">
              <span className="block text-xs tabular-nums text-ld-text2">
                {formatDate(item.created_at)}
              </span>
              {/* Only worth surfacing once a practical has actually been
                  revised; "v1" on everything is noise. */}
              {item.version_number > 1 && (
                <span className="mt-0.5 block text-[11px] tabular-nums text-ld-text2">
                  v{item.version_number}
                </span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
