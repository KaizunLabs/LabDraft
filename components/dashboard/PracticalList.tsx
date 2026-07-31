import type { PracticalSummary } from "@/lib/dashboard/summary";
import ListRow, { ListEmpty } from "@/components/ui/ListRow";

/**
 * A list of practicals — used by the dashboard, the library and favourites.
 *
 * All three now render through the shared ListRow primitive, which is the
 * point: they previously had their own row markup and had drifted apart in
 * spacing, date format and how a favourite was marked.
 *
 * Server Component: no JavaScript and no data fetching of its own. It receives
 * already-fetched summaries from the page, which keeps the dashboard to a
 * single concurrent round of queries instead of a waterfall.
 *
 * Renders metadata only — title, subject, language, version. The practical's
 * content is never loaded here; following a link fetches it from
 * /api/v1/practicals/[id]/current, so opening one costs one request and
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
  emptyAction,
  /** Continues numbering across pages, so row 21 reads "21", not "01". */
  startIndex = 0
}: {
  items: PracticalSummary[];
  emptyTitle: string;
  emptyHint: string;
  emptyAction?: { href: string; label: string };
  startIndex?: number;
}) {
  if (items.length === 0) {
    return <ListEmpty message={`${emptyTitle} — ${emptyHint}`} action={emptyAction} />;
  }

  return (
    <div>
      {items.map((item, i) => (
        <ListRow
          key={item.id}
          index={startIndex + i + 1}
          title={item.title}
          href={`/dashboard/practicals/${item.lineage_id}`}
          favourite={item.is_favorite}
          date={formatDate(item.created_at)}
          meta={[
            LAB_TYPE_LABELS[item.lab_type] ?? item.lab_type,
            item.subject,
            item.language,
            // Only worth surfacing once a practical has actually been
            // revised; "v1" on everything is noise.
            item.version_number > 1 ? `v${item.version_number}` : null
          ]
            .filter(Boolean)
            .join(" · ")}
        />
      ))}
    </div>
  );
}
