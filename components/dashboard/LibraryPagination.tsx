import Link from "next/link";

/**
 * Pagination as plain links.
 *
 * Anchors rather than buttons, so pages are navigable without JavaScript,
 * bookmarkable, and openable in a new tab — the behaviour a user expects from
 * something that looks like a link.
 *
 * Server Component; adds nothing to the bundle.
 *
 * Every link carries the current filters forward. Dropping them would silently
 * widen the result set on page 2, which reads as data appearing from nowhere.
 */
export default function LibraryPagination({
  page,
  totalPages,
  total,
  searchParams
}: {
  page: number;
  totalPages: number;
  total: number;
  searchParams: Record<string, string | string[] | undefined>;
}) {
  if (totalPages <= 1) {
    return (
      <p className="mt-4 text-ld11 text-ld-text2">
        {total} {total === 1 ? "practical" : "practicals"}
      </p>
    );
  }

  const hrefFor = (target: number) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(searchParams)) {
      if (key === "page" || value === undefined) continue;
      params.set(key, Array.isArray(value) ? (value[0] ?? "") : value);
    }
    if (target > 1) params.set("page", String(target));
    const qs = params.toString();
    return `/dashboard/practicals${qs ? `?${qs}` : ""}`;
  };

  return (
    <nav className="mt-5 flex items-center justify-between gap-4" aria-label="Pagination">
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} className="inline-flex items-center gap-1 rounded-ldXs border border-ld-border px-2.5 py-1.5 font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-text2 transition-colors hover:border-ld-borderFocus hover:text-ld-text" rel="prev">
          ← Previous
        </Link>
      ) : (
        // A disabled span rather than a link, so keyboard and screen-reader
        // users are not offered a control that goes nowhere.
        <span className="inline-flex items-center gap-1 rounded-ldXs border border-ld-border px-2.5 py-1.5 font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-text2 transition-colors hover:border-ld-borderFocus hover:text-ld-text pointer-events-none opacity-40" aria-disabled="true">
          ← Previous
        </span>
      )}

      <span className="text-ld11 tabular-nums text-ld-text2">
        Page {page} of {totalPages} · {total} total
      </span>

      {page < totalPages ? (
        <Link href={hrefFor(page + 1)} className="inline-flex items-center gap-1 rounded-ldXs border border-ld-border px-2.5 py-1.5 font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-text2 transition-colors hover:border-ld-borderFocus hover:text-ld-text" rel="next">
          Next →
        </Link>
      ) : (
        <span className="inline-flex items-center gap-1 rounded-ldXs border border-ld-border px-2.5 py-1.5 font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-text2 transition-colors hover:border-ld-borderFocus hover:text-ld-text pointer-events-none opacity-40" aria-disabled="true">
          Next →
        </span>
      )}
    </nav>
  );
}
