import Link from "next/link";
import { redirect } from "next/navigation";

import ListRow, { ListEmpty } from "@/components/ui/ListRow";
import Eyebrow from "@/components/ui/Eyebrow";
import ButtonLink from "@/components/ui/ButtonLink";
import { Favourites } from "@/lib/icons";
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
  searchParams: searchParamsPromise
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const searchParams = await searchParamsPromise;
  const viewer = await getViewer();
  if (!viewer.userId) redirect("/auth/login?next=%2Fdashboard%2Fpracticals");
  if (!canViewHistory(viewer).allowed) redirect("/");

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (value === undefined) continue;
    params.set(key, Array.isArray(value) ? (value[0] ?? "") : value);
  }
  const query = parseListQuery(params);

  const supabase = await createClient();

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
      

      <main className="page-fade-in mx-auto w-full max-w-6xl px-6 py-10">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
          <div className="min-w-0">
            <Eyebrow>
              {query.deleted ? "Trash" : query.favoritesOnly ? "Favourites" : "Library"}
            </Eyebrow>
            <h1 className="mt-3 font-display text-ldTitle font-bold text-ld-text">
              {query.deleted
                ? "Deleted practicals"
                : query.favoritesOnly
                  ? "Your favourites"
                  : "Your practicals"}
            </h1>
            {query.deleted && (
              <p className="mt-3 text-ld13 leading-relaxed text-ld-text2">
                Deleted practicals are kept, not destroyed. Restore any of them below.
              </p>
            )}
          </div>
          <ButtonLink variant="primary" href="/practical" className="shrink-0">
            New practical
          </ButtonLink>
        </div>

        {actionError && (
          <p
            role="alert"
            className="mt-6 rounded-ldSm border border-ld-danger/30 bg-ld-danger/10 px-3 py-2.5 text-ld12 leading-relaxed text-ld-danger"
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
          // Neutral, not danger: nothing is broken and the only action is to
          // refresh.
          <p
            role="status"
            className="mt-6 rounded-ldSm border border-ld-border bg-ld-elevated px-3 py-2.5 text-ld12 leading-relaxed text-ld-text2"
          >
            Your library couldn&apos;t be loaded just now. Please refresh in a moment.
          </p>
        ) : items.length === 0 ? (
          <div className="mt-6">
            <ListEmpty
              message={
                query.deleted
                  ? "Trash is empty — practicals you delete will appear here and can be restored."
                  : total === 0
                    ? "Nothing here yet — generate a practical and save it to start building your library."
                    : "No practicals match these filters."
              }
              action={
                query.deleted
                  ? undefined
                  : total === 0
                    ? { href: "/practical", label: "Generate a practical" }
                    : { href: "/dashboard/practicals", label: "Clear filters" }
              }
            />
          </div>
        ) : (
          <div className="mt-6 border-t border-ld-border">
            {items.map((raw, i) => {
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
                <ListRow
                  key={item.id}
                  // Continues across pages, so page 2 starts at 21 not 01.
                  index={query.offset + i + 1}
                  title={item.title}
                  href={`/dashboard/practicals/${item.lineage_id}`}
                  favourite={item.is_favorite}
                  date={formatDate(item.created_at)}
                  meta={[
                    LAB_TYPE_LABELS[item.lab_type] ?? item.lab_type,
                    item.subject,
                    item.language,
                    item.version_number > 1 ? `v${item.version_number}` : null
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  // Server Actions bound to forms — no client JS. Passed as a
                  // slot rather than using ListRow's click callback, which
                  // could not work with JavaScript disabled.
                  actions={
                    query.deleted ? (
                      <form action={restoreFromTrashAction}>
                        <input type="hidden" name="id" value={item.id} />
                        <input type="hidden" name="returnTo" value={returnTo} />
                        <button
                          type="submit"
                          className="rounded-ldXs px-2 py-1 font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-text2 transition-colors hover:bg-ld-surface hover:text-ld-text"
                        >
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
                            aria-label={item.is_favorite ? "Remove favourite" : "Add favourite"}
                            className="grid h-7 w-7 place-items-center rounded-ldXs transition-colors hover:bg-ld-surface"
                          >
                            <Favourites
                              size={15}
                              strokeWidth={1.6}
                              aria-hidden
                              className={
                                item.is_favorite
                                  ? "fill-ld-accent text-ld-accent"
                                  : "text-ld-rdFaint"
                              }
                            />
                          </button>
                        </form>
                        <form action={softDeleteAction}>
                          <input type="hidden" name="id" value={item.id} />
                          <input type="hidden" name="returnTo" value={returnTo} />
                          <button
                            type="submit"
                            className="rounded-ldXs px-2 py-1 font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-text2 transition-colors hover:bg-ld-surface hover:text-ld-danger"
                          >
                            Delete
                          </button>
                        </form>
                      </>
                    )
                  }
                />
              );
            })}
          </div>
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
