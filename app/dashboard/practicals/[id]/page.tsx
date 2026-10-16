import SavedPracticalResult from "@/components/dashboard/SavedPracticalResult";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { canViewHistory } from "@/lib/auth/capabilities";
import { getViewer } from "@/lib/auth/viewer";
import {
  recordOpen,
  restoreFromTrashAction,
  restoreRevisionAction,
  softDeleteAction,
  toggleFavoriteAction
} from "@/lib/dashboard/actions";
import { getCurrentVersion, getVersions, resolveLineage } from "@/lib/practicals/repository";
import { isUuid } from "@/lib/practicals/validation";
import { createClient } from "@/lib/supabase/server";

/**
 * /dashboard/practicals/[id] — practical detail.
 *
 * Server Component. Every action is a Server Action bound to a form, and the
 * content sections use native `<details>`, so the whole page — including
 * expanding a section and restoring a revision — works with JavaScript
 * disabled and adds ~0 kB to the bundle.
 *
 * ## Lazy revision history (requirement 3)
 *
 * The revision list is fetched **only** when `?revisions=1` is present. This
 * is genuinely lazy, not merely hidden: with the parameter absent, the
 * `getVersions` query never runs at all. A `<details>` element that rendered
 * the list collapsed would still have paid for the query on every page view.
 *
 * The revision list itself is metadata-only — version number, timestamps,
 * author, AI provenance, change summary. Opening a specific revision's content
 * is a separate navigation.
 *
 * ## Content
 *
 * This page fetches `generated_result` because it *is* the "open the selected
 * revision" step (requirement 4). Nothing upstream of it — the dashboard, the
 * library, the revision list — ever selects that column.
 */

export const dynamic = "force-dynamic";

const LAB_TYPE_LABELS: Record<string, string> = {
  programming: "Programming",
  general: "General",
  code_studio: "Code Studio"
};

/** Human labels for the keys a generated practical can contain. */
const SECTION_LABELS: Record<string, string> = {
  aim: "Aim",
  theory: "Theory",
  algorithm: "Algorithm",
  code: "Code",
  expectedOutput: "Expected output",
  conclusion: "Conclusion"
};

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC"
  });
}

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <span className="shrink-0 text-[11px] uppercase tracking-widest text-ld-text2">{label}</span>
      <span className="text-right text-sm text-ld-text">{value ?? "—"}</span>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card-ld p-5">
      <h2 className="mb-2 text-sm font-bold uppercase tracking-widest text-ld-text">{title}</h2>
      {children}
    </section>
  );
}

export default async function PracticalDetailPage({
  params: paramsPromise,
  searchParams: searchParamsPromise
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ revisions?: string; error?: string }>;
}) {
  const params = await paramsPromise;
  const searchParams = await searchParamsPromise;
  const viewer = await getViewer();
  if (!viewer.userId) {
    redirect(`/auth/login?next=${encodeURIComponent(`/dashboard/practicals/${params.id}`)}`);
  }
  if (!canViewHistory(viewer).allowed) redirect("/");
  if (!isUuid(params.id)) notFound();

  const supabase = await createClient();

  const lineage = await resolveLineage(supabase, params.id);
  // RLS makes another user's practical invisible, so "missing" and "someone
  // else's" produce the same 404 — a 403 would confirm the id exists.
  if (!lineage) notFound();

  const current = (await getCurrentVersion(supabase, lineage)) as Record<string, unknown> | null;
  if (!current) notFound();

  // Records the open (requirement 5) and stamps last_opened_at. Not awaited —
  // bookkeeping must not delay the read.
  void recordOpen(lineage, viewer.userId);

  const showRevisions = searchParams.revisions === "1";
  // The lazy part: this query only exists inside the branch.
  const revisions = showRevisions ? await getVersions(supabase, lineage) : [];

  // Where a failed Server Action returns the user, preserving the expanded
  // revision list. Validated by safeRedirectPath before it is used.
  const returnTo = `/dashboard/practicals/${lineage}${showRevisions ? "?revisions=1" : ""}`;
  const actionError = typeof searchParams.error === "string" ? searchParams.error : null;

  const isDeleted = Boolean(current.deleted_at);
  const isFavorite = Boolean(current.is_favorite);
  const result = (current.generated_result ?? {}) as Record<string, unknown>;

  const sections = Object.entries(result).filter(
    ([, value]) => typeof value === "string" && value.trim().length > 0
  ) as [string, string][];

  return (
    <>
      

      <main className="page-fade-in mx-auto w-full max-w-6xl px-6 py-10">
        <Link
          href={isDeleted ? "/dashboard/practicals?deleted=true" : "/dashboard/practicals"}
          className="text-xs text-ld-text2 underline underline-offset-4"
        >
          ← Back to {isDeleted ? "trash" : "library"}
        </Link>

        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="section-kicker">
              — {LAB_TYPE_LABELS[String(current.lab_type)] ?? String(current.lab_type)}
            </p>
            <h1 className="mt-2 flex items-center gap-3 text-3xl font-bold tracking-tight text-ld-text">
              <span className="min-w-0 break-words">{String(current.title)}</span>
              {isFavorite && (
                <span className="shrink-0 text-2xl text-ld-accent" aria-label="Favourite">
                  ★
                </span>
              )}
            </h1>
            <p className="mt-2 text-sm text-ld-text2">
              {[current.subject, current.language].filter(Boolean).join(" · ") || "No subject set"}
            </p>
          </div>

          {/* ── Actions: Server Actions bound to forms, no client JS ──── */}
          <div className="flex flex-wrap items-center gap-2">
            {isDeleted ? (
              <form action={restoreFromTrashAction}>
                <input type="hidden" name="id" value={lineage} />
                <input type="hidden" name="returnTo" value={returnTo} />
                <button type="submit" className="btn-ld-primary text-sm">
                  Restore from trash
                </button>
              </form>
            ) : (
              <>
                <form action={toggleFavoriteAction}>
                  <input type="hidden" name="id" value={lineage} />
                  <input type="hidden" name="next" value={isFavorite ? "false" : "true"} />
                  <input type="hidden" name="returnTo" value={returnTo} />
                  <button type="submit" className="btn-ld-ghost text-sm">
                    {isFavorite ? "★ Remove favourite" : "☆ Favourite"}
                  </button>
                </form>
                <form action={softDeleteAction}>
                  <input type="hidden" name="id" value={lineage} />
                  <input type="hidden" name="returnTo" value={returnTo} />
                  <button type="submit" className="btn-ld-ghost text-sm">
                    Delete
                  </button>
                </form>
              </>
            )}
          </div>
        </div>

        {actionError && (
          <p
            role="status"
            className="mt-4 rounded-ldSm border border-ld-danger/30 bg-ld-danger/10 px-3 py-2.5 text-ld12 text-ld-danger"
          >
            {actionError}
          </p>
        )}

        {isDeleted && (
          <p
            role="status"
            className="mt-4 rounded-ldSm border border-ld-border bg-ld-elevated px-3 py-2.5 text-ld12 text-ld-text2"
          >
            This practical is in the trash. It has not been destroyed — restore it above to bring it
            back.
          </p>
        )}

        <div className="mt-8 grid gap-6 lg:grid-cols-3">
          {/* ── Current revision content ──────────────────────────────── */}
          <div className="grid gap-6 lg:col-span-2">
            <Panel title={`Current revision — v${String(current.version_number)}`}>
              {(current.lab_type === "programming" || current.lab_type === "general") ? (
                <SavedPracticalResult raw={result} metadata={(current.metadata ?? {}) as Record<string, unknown>} labType={String(current.lab_type)} subject={String(current.subject ?? "")} language={String(current.language ?? "")} title={String(current.title)} />
              ) : sections.length === 0 ? (
                <p className="py-4 text-sm text-ld-text2">
                  This revision has no readable sections.
                </p>
              ) : (
                <div className="grid gap-2">
                  {sections.map(([key, value]) => (
                    // Native <details>: expand/collapse with zero JavaScript.
                    <details key={key} className="rounded-lg border border-current/10">
                      <summary className="cursor-pointer px-4 py-2.5 text-sm font-medium text-ld-text">
                        {SECTION_LABELS[key] ?? key}
                        <span className="ml-2 text-xs font-normal tabular-nums text-ld-text2">
                          {value.length.toLocaleString("en-GB")} chars
                        </span>
                      </summary>
                      <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words border-t border-current/10 px-4 py-3 text-xs leading-relaxed text-ld-text2">
                        {value}
                      </pre>
                    </details>
                  ))}
                </div>
              )}
            </Panel>

            {/* ── Revision history — lazy ───────────────────────────── */}
            <Panel title="Revision history">
              {!showRevisions ? (
                <div className="py-2">
                  <p className="text-sm text-ld-text2">
                    This practical has {Number(current.version_number)}{" "}
                    {Number(current.version_number) === 1 ? "revision" : "revisions"}.
                  </p>
                  {/* A link, not a toggle: with the parameter absent the
                      history query never runs, so this is genuinely lazy
                      rather than merely collapsed. */}
                  <Link
                    href={`/dashboard/practicals/${lineage}?revisions=1`}
                    className="btn-ld-ghost mt-3 inline-flex text-sm"
                  >
                    Load revision history
                  </Link>
                </div>
              ) : (
                <ul className="divide-y divide-current/10">
                  {revisions.map((raw) => {
                    const rev = raw as unknown as {
                      id: string;
                      version_number: number;
                      created_at: string;
                      change_summary: string | null;
                      title: string;
                      ai_provider: string | null;
                      ai_model: string | null;
                    };
                    const isCurrent = rev.id === current.id;

                    return (
                      <li
                        key={rev.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <span className="min-w-0">
                          <span className="flex items-center gap-2">
                            <span className="text-sm font-medium tabular-nums text-ld-text">
                              v{rev.version_number}
                            </span>
                            {isCurrent && (
                              <span className="rounded-ldXs bg-ld-success/15 px-1.5 py-0.5 font-mono text-ld10 font-semibold text-ld-success">
                                CURRENT
                              </span>
                            )}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-ld-text2">
                            {rev.change_summary ?? rev.title}
                            {rev.ai_model ? ` · ${rev.ai_model}` : ""}
                          </span>
                        </span>

                        <span className="flex shrink-0 items-center gap-3">
                          <span className="text-xs tabular-nums text-ld-text2">
                            {formatDateTime(rev.created_at)}
                          </span>
                          {!isCurrent && !isDeleted && (
                            <form action={restoreRevisionAction}>
                              <input type="hidden" name="versionId" value={rev.id} />
                              <input type="hidden" name="returnTo" value={returnTo} />
                              {/* Appends a NEW revision carrying this one's
                                  content — history is never truncated. */}
                              <button type="submit" className="btn-ld-ghost text-xs">
                                Restore
                              </button>
                            </form>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>
          </div>

          {/* ── Metadata ─────────────────────────────────────────────── */}
          <div className="grid gap-6">
            <Panel title="Version">
              <div className="divide-y divide-current/10">
                <Meta label="Version" value={`v${String(current.version_number)}`} />
                <Meta label="Created" value={formatDateTime(String(current.created_at))} />
                <Meta
                  label="Last opened"
                  value={formatDateTime((current.last_opened_at as string) ?? null)}
                />
                <Meta label="Favourite" value={isFavorite ? "Yes" : "No"} />
                <Meta label="Visibility" value={String(current.visibility ?? "private")} />
                {current.change_summary ? (
                  <Meta label="Change" value={String(current.change_summary)} />
                ) : null}
              </div>
            </Panel>

            <Panel title="AI metadata">
              <div className="divide-y divide-current/10">
                <Meta label="Provider" value={(current.ai_provider as string) ?? null} />
                <Meta label="Model" value={(current.ai_model as string) ?? null} />
                <Meta
                  label="Generation time"
                  value={
                    current.generation_ms ? `${Number(current.generation_ms).toLocaleString("en-GB")} ms` : null
                  }
                />
                <Meta
                  label="Tokens"
                  value={
                    current.generation_tokens
                      ? Number(current.generation_tokens).toLocaleString("en-GB")
                      : null
                  }
                />
                <Meta label="Prompt version" value={(current.prompt_version as string) ?? null} />
                <Meta
                  label="Pipeline version"
                  value={(current.generation_version as string) ?? null}
                />
              </div>
            </Panel>

            <Panel title="Branding">
              <div className="divide-y divide-current/10">
                <Meta label="Generated by" value={String(current.generated_by ?? "LabDraft")} />
                <Meta label="Branding" value={(current.branding_version as string) ?? null} />
                <Meta label="Watermark" value={(current.watermark_version as string) ?? null} />
              </div>
            </Panel>
          </div>
        </div>
      </main>
    </>
  );
}
