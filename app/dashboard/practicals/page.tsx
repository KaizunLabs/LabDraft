import Link from "next/link";
import { redirect } from "next/navigation";

import MainNavbar from "@/components/MainNavbar";
import LibraryFilters from "@/components/dashboard/LibraryFilters";
import LibraryPagination from "@/components/dashboard/LibraryPagination";
import { canViewHistory } from "@/lib/auth/capabilities";
import { getViewer } from "@/lib/auth/viewer";
import { restoreFromTrashAction, softDeleteAction, toggleFavoriteAction } from "@/lib/dashboard/actions";
import { getFilterFacets, listPracticals } from "@/lib/practicals/repository";
import { parseListQuery } from "@/lib/practicals/validation";
import { createClient } from "@/lib/supabase/server";

/**
 * /dashboard/practicals — the full library.
 *
 * Server Component end to end. Filters arrive as query parameters from a GET
 * form, pagination is anchors, and the row actions are Server Actions bound to
 * plain forms — so the entire screen works without JavaScript and contributes
 * ~0 kB to the client bundle (requirement 6).
 *
 * Data comes from the repository directly rather than by fetching
 * /api/v1/practicals over HTTP. Calling our own API from a Server Component
 * would add a network round trip, re-authenticate a request we have already
 * authorised, and re-serialise data we are about to render. Both paths share
 * the same repository and the same capability layer, so there is one
 * authorization story and no duplicated logic.
 *
 * `generated_result` is never selected here — listPracticals returns metadata
 * only (requirement 4).
 */

export const dynamic = "force-dynamic";

const LAB_TYPE_LABELS: Record<string, string> = {
  programming: "Programming",
  general: "General",
  code_studio: "Code Studio"
};

function formatDate(value: string): string {
  // Fixed locale + UTC so server and client render identically.
  return new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  });
}

export default async function LibraryPage({
  searchParams
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const viewer = await getViewer();
  if (!viewer.userId) redirect("/auth/login?next=%2Fdashboard%2Fpracticals");
  if (!canViewHistory(viewer).allowed) redirect("/");

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (value === undefined) continue;
    params.set(key, Array.isArray(value) ? (value[0] ?? "") : value);
  }
  const query = parseListQuery(params);

  const supabase = createClient();

  let items: Record<string, unknown>[] = [];
  let total = 0;
  let facets = { subjects: [] as string[], languages: [] as string[] };
  let failed = false;

  try {
    const [list, f] = await Promise.all([
      listPracticals(supabase, query),
      getFilterFacets(supabase)
    ]);
    items = list.items as Record<string, unknown>[];
    total = list.total;
    facets = f;
  } catch (err) {
    console.error("[LabDraft Dashboard] library load failed:", err);
    failed = true;
  }

  const totalPages = Math.max(1, Math.ceil(total / query.perPage));

  // Where a failed Server Action sends the user back to, so their filters and
  // page survive the round trip. Validated by safeRedirectPath before use.
  const returnTo = `/dashboard/practicals${params.toString() ? `?${params.toString()}` : ""}`;
  const actionError = typeof searchParams.error === "string" ? searchParams.error : null;

  return (
    <>
      <MainNavbar />

      <main className="page-fade-in mx-auto w-full max-w-6xl px-6 py-10">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <p className="section-kicker">— {query.deleted ? "Trash" : "Library"}</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-ld-text">
              {query.deleted ? "Deleted practicals" : "Your practicals"}
            </h1>
          </div>
          <Link href="/dashboard" className="text-xs text-ld-text2 underline underline-offset-4">
            ← Back to dashboard
          </Link>
        </div>

        {query.deleted && (
          <p className="mt-3 text-sm leading-relaxed text-ld-text2">
            Deleted practicals are kept, not destroyed. Restore any of them below.
          </p>
        )}

        {actionError && (
          <p
            role="status"
            className="mt-4 rounded-lg bg-red-500/10 px-4 py-2.5 text-sm text-red-700 dark:text-red-400"
          >
            {actionError}
          </p>
        )}

        <div className="mt-6">
          <LibraryFilters
            state={{
              q: params.get("q") ?? "",
              labType: query.labType ?? "",
              subject: query.subject ?? "",
              language: query.language ?? "",
              visibility: query.visibility ?? "",
              favorites: query.favoritesOnly,
              deleted: query.deleted,
              sort: query.sort
            }}
            subjects={facets.subjects}
            languages={facets.languages}
          />
        </div>

        {failed ? (
          <p role="status" className="mt-6 rounded-lg bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-400">
            Your library couldn&apos;t be loaded just now. Please refresh in a moment.
          </p>
        ) : items.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-current/15 px-6 py-12 text-center">
            <p className="text-sm font-medium text-ld-text">
              {query.deleted ? "Trash is empty" : "Nothing here"}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-ld-text2">
              {query.deleted
                ? "Practicals you delete will appear here and can be restored."
                : total === 0
                  ? "Generate a practical and save it to start building your library."
                  : "No practicals match these filters."}
            </p>
            {!query.deleted && (
              <Link href="/practical" className="btn-ld-ghost mt-5 inline-flex">
                Generate a practical
              </Link>
            )}
          </div>
        ) : (
          <ul className="mt-6 grid gap-3">
            {items.map((raw) => {
              const item = raw as {
                id: string;
                lineage_id: string;
                title: string;
                subject: string | null;
                language: string | null;
                lab_type: string;
                is_favorite: boolean;
                version_number: number;
                created_at: string;
              };

              return (
                <li key={item.id} className="card-ld flex items-center gap-4 p-4">
                  <Link
                    href={`/dashboard/practicals/${item.lineage_id}`}
                    className="min-w-0 flex-1 transition-opacity hover:opacity-70"
                  >
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-ld-text">
                        {item.title}
                      </span>
                      {item.is_favorite && (
                        <span className="shrink-0 text-amber-500" aria-label="Favourite">
                          ★
                        </span>
                      )}
                      {item.version_number > 1 && (
                        <span className="shrink-0 rounded bg-current/10 px-1.5 py-0.5 text-[10px] tabular-nums text-ld-text2">
                          v{item.version_number}
                        </span>
                      )}
                    </span>
                    <span className="mt-1 block truncate text-xs text-ld-text2">
                      {[
                        LAB_TYPE_LABELS[item.lab_type] ?? item.lab_type,
                        item.subject,
                        item.language,
                        formatDate(item.created_at)
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </Link>

                  {/* Server Actions bound to forms — no client JS. */}
                  <div className="flex shrink-0 items-center gap-2">
                    {query.deleted ? (
                      <form action={restoreFromTrashAction}>
                        <input type="hidden" name="id" value={item.id} />
                        <input type="hidden" name="returnTo" value={returnTo} />
                        <button type="submit" className="btn-ld-ghost text-xs">
                          Restore
                        </button>
                      </form>
                    ) : (
                      <>
                        <form action={toggleFavoriteAction}>
                          <input type="hidden" name="id" value={item.id} />
                          <input
                            type="hidden"
                            name="next"
                            value={item.is_favorite ? "false" : "true"}
                          />
                          <input type="hidden" name="returnTo" value={returnTo} />
                          <button
                            type="submit"
                            className="btn-ld-ghost text-xs"
                            aria-label={item.is_favorite ? "Remove favourite" : "Add favourite"}
                          >
                            {item.is_favorite ? "★" : "☆"}
                          </button>
                        </form>
                        <form action={softDeleteAction}>
                          <input type="hidden" name="id" value={item.id} />
                          <input type="hidden" name="returnTo" value={returnTo} />
                          <button type="submit" className="btn-ld-ghost text-xs">
                            Delete
                          </button>
                        </form>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <LibraryPagination
          page={query.page}
          totalPages={totalPages}
          total={total}
          searchParams={searchParams}
        />
      </main>
    </>
  );
}
