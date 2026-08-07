import Link from "next/link";

import { SAVED_LAB_TYPES } from "@/lib/lab-types";
import { SORT_OPTIONS, VISIBILITIES } from "@/lib/practicals/validation";

/**
 * Library filter bar.
 *
 * A plain `<form method="get">`. Submitting it navigates to the same route
 * with the chosen values as query parameters, which the page then reads
 * server-side — so filtering, searching and sorting need **no JavaScript at
 * all** and work with it disabled.
 *
 * Server Component. The entire library screen adds nothing to the client
 * bundle, which is the same property that keeps /dashboard at ~190 B.
 *
 * Note there is no hidden `page` field: changing a filter must reset to page
 * 1, and omitting the parameter does exactly that. Carrying it forward would
 * strand the user on an empty page 7 of a two-page result.
 */

const SORT_LABELS: Record<string, string> = {
  recent: "Recent",
  last_opened: "Last opened",
  oldest: "Oldest",
  favorites: "Favourites first",
  name: "Name (A–Z)"
};

const LAB_TYPE_LABELS: Record<string, string> = {
  programming: "Programming",
  general: "General",
  code_studio: "Code Studio"
};

export type FilterState = {
  q: string;
  labType: string;
  subject: string;
  language: string;
  visibility: string;
  favorites: boolean;
  deleted: boolean;
  sort: string;
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1">
      <span className="text-[11px] font-medium uppercase tracking-widest text-ld-text2">
        {label}
      </span>
      {children}
    </label>
  );
}

export default function LibraryFilters({
  state,
  subjects,
  languages
}: {
  state: FilterState;
  subjects: string[];
  languages: string[];
}) {
  return (
    <form method="get" className="rounded-ldMd border border-ld-border bg-ld-surface p-4 sm:p-5">
      {/* The trash view is a separate mode, not a filter — carrying it in the
          form would let it be silently toggled by an unrelated change. */}
      {state.deleted && <input type="hidden" name="deleted" value="true" />}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2">
          <Field label="Search">
            <input
              type="search"
              name="q"
              defaultValue={state.q}
              placeholder="Title, subject or language"
              className="w-full min-w-0 rounded-ldXs border border-ld-border bg-ld-bg px-2.5 py-1.5 text-ld12 text-ld-text transition-colors focus:border-ld-accent focus:outline-none"
            />
          </Field>
        </div>

        <Field label="Lab type">
          <select name="labType" defaultValue={state.labType} className="w-full min-w-0 rounded-ldXs border border-ld-border bg-ld-bg px-2.5 py-1.5 text-ld12 text-ld-text transition-colors focus:border-ld-accent focus:outline-none">
            <option value="">All</option>
            {SAVED_LAB_TYPES.map((t) => (
              <option key={t} value={t}>
                {LAB_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Sort by">
          <select name="sort" defaultValue={state.sort} className="w-full min-w-0 rounded-ldXs border border-ld-border bg-ld-bg px-2.5 py-1.5 text-ld12 text-ld-text transition-colors focus:border-ld-accent focus:outline-none">
            {SORT_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {SORT_LABELS[s]}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Subject">
          <select name="subject" defaultValue={state.subject} className="w-full min-w-0 rounded-ldXs border border-ld-border bg-ld-bg px-2.5 py-1.5 text-ld12 text-ld-text transition-colors focus:border-ld-accent focus:outline-none">
            <option value="">All</option>
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Language">
          <select name="language" defaultValue={state.language} className="w-full min-w-0 rounded-ldXs border border-ld-border bg-ld-bg px-2.5 py-1.5 text-ld12 text-ld-text transition-colors focus:border-ld-accent focus:outline-none">
            <option value="">All</option>
            {languages.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Visibility">
          <select name="visibility" defaultValue={state.visibility} className="w-full min-w-0 rounded-ldXs border border-ld-border bg-ld-bg px-2.5 py-1.5 text-ld12 text-ld-text transition-colors focus:border-ld-accent focus:outline-none">
            {/* Reserved for collaboration — only 'private' exists in practice
                today, but the control is wired so nothing has to change when
                sharing lands. */}
            <option value="">All</option>
            {VISIBILITIES.map((v) => (
              <option key={v} value={v}>
                {v.charAt(0).toUpperCase() + v.slice(1)}
              </option>
            ))}
          </select>
        </Field>

        <div className="flex items-end gap-3">
          <label className="flex items-center gap-2 pb-2 text-sm text-ld-text">
            <input
              type="checkbox"
              name="favorites"
              value="true"
              defaultChecked={state.favorites}
              className="h-4 w-4 accent-current"
            />
            Favourites only
          </label>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" className="inline-flex shrink-0 items-center justify-center gap-2 rounded-ldSm bg-ld-accent px-4 py-2 text-ld12 font-medium text-ld-onAccent transition-colors hover:bg-ld-warm">
          Apply
        </button>
        {/* A link, not a reset button: reset would restore the previously
            submitted values, not clear them. */}
        <Link
          href={state.deleted ? "/dashboard/practicals?deleted=true" : "/dashboard/practicals"}
          className="text-ld11 text-ld-text2 underline underline-offset-4 hover:text-ld-text"
        >
          Clear filters
        </Link>
        <span className="flex-1" />
        <Link
          href={state.deleted ? "/dashboard/practicals" : "/dashboard/practicals?deleted=true"}
          className="text-ld11 text-ld-text2 underline underline-offset-4 hover:text-ld-text"
        >
          {state.deleted ? "← Back to library" : "View trash"}
        </Link>
      </div>
    </form>
  );
}
