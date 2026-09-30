import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { ListQuery, SavePracticalInput, UpdatePracticalInput } from "./validation";

/**
 * Database access for saved practicals.
 *
 * Every function here takes the caller's Supabase client — the anon-key
 * client from lib/supabase/server.ts, which acts *as the user*. That means
 * RLS is the real ownership control on every query below, and none of these
 * functions needs (or contains) a `where user_id = ...` ownership check of
 * its own. The database refuses to return another user's row regardless of
 * what this layer asks for.
 *
 * A service-role client must never be passed in here. It bypasses RLS, which
 * would silently turn every one of these into a cross-tenant read.
 */

/**
 * Columns returned by list endpoints.
 *
 * `generated_result` is deliberately absent. It is capped at 1 MB per row
 * (migration 005), so selecting it for a 20-item page could move 20 MB to
 * render a list of titles. It is fetched only when a single practical is
 * opened. This one omission is the difference between a list endpoint that
 * stays fast and one that degrades as users save more.
 */
const LIST_COLUMNS = [
  "id",
  "lineage_id",
  "lab_type",
  "title",
  "subject",
  "language",
  "is_favorite",
  "version_number",
  "created_at",
  "updated_at",
  "last_opened_at",
  "deleted_at",
  "ai_provider",
  "ai_model",
  "generated_by"
].join(", ");

export type PracticalListItem = Record<string, unknown>;

export type ListResult = {
  items: PracticalListItem[];
  total: number;
};

/**
 * Resolves the lineage filter for a practical id.
 *
 * `coalesce(parent_practical_id, id) = lineage` is not expressible in
 * PostgREST's filter grammar, but it is exactly equivalent to
 * `id = lineage OR parent_practical_id = lineage` — the original has a null
 * parent and its own id as the lineage, every revision carries the parent.
 * That form maps directly onto `.or()`.
 */
function lineageFilter(lineageId: string): string {
  return `id.eq.${lineageId},parent_practical_id.eq.${lineageId}`;
}

/**
 * Lists the newest version of each practical lineage.
 *
 * Reads `latest_practicals` (migration 011), so revisions never appear as
 * separate entries. `count: "exact"` is requested in the same round trip so
 * pagination metadata does not cost a second query.
 */
export async function listPracticals(
  supabase: SupabaseClient,
  query: ListQuery
): Promise<ListResult> {
  let builder = supabase
    .from("latest_practicals")
    .select(LIST_COLUMNS, { count: "exact" });

  builder = query.deleted
    ? builder.not("deleted_at", "is", null)
    : builder.is("deleted_at", null);

  if (query.labType) builder = builder.eq("lab_type", query.labType);
  if (query.subject) builder = builder.eq("subject", query.subject);
  if (query.language) builder = builder.eq("language", query.language);
  if (query.visibility) builder = builder.eq("visibility", query.visibility);
  if (query.favoritesOnly) builder = builder.eq("is_favorite", true);

  if (query.search) {
    // `search` is already reduced to `[a-z0-9]` tokens joined with `&`
    // (see buildSearchQuery) — to_tsquery's operator characters cannot
    // survive that, so this cannot be steered by the caller.
    builder = builder.textSearch("search_vector", query.search, { config: "simple" });
  }

  // Sort inlined rather than extracted to a helper: a generic helper cannot
  // preserve the builder's chained type without an `any` cast, and the cast
  // would hide a genuine mistake (ordering by a column the view lacks).
  switch (query.sort) {
    case "oldest":
      builder = builder.order("created_at", { ascending: true });
      break;
    case "favorites":
      // Favourites first, then newest within each group — a flat is_favorite
      // sort would leave the non-favourites in arbitrary order.
      builder = builder
        .order("is_favorite", { ascending: false })
        .order("created_at", { ascending: false });
      break;
    case "last_opened":
      // nullsFirst: false so never-opened practicals sink to the bottom
      // rather than leading the list.
      builder = builder.order("last_opened_at", { ascending: false, nullsFirst: false });
      break;
    case "name":
      // Case-insensitive, matching saved_practicals_user_title_idx. A plain
      // `title` sort would order "apple" after "Zebra".
      builder = builder.order("title", { ascending: true });
      break;
    case "recent":
    default:
      builder = builder.order("created_at", { ascending: false });
      break;
  }

  builder = builder.range(query.offset, query.offset + query.perPage - 1);

  const { data, error, count } = await builder;
  if (error) throw error;

  // supabase-js parses the column list at the type level to infer the row
  // shape. LIST_COLUMNS is assembled at runtime, so that inference cannot see
  // it and falls back to an error type. The cast restores the honest shape;
  // the client here is untyped anyway (no generated database types yet), so
  // nothing stricter is available to assert against.
  return { items: (data ?? []) as unknown as PracticalListItem[], total: count ?? 0 };
}

/**
 * Distinct subjects and languages in the user's library, for the filter
 * dropdowns.
 *
 * Offering only values the user actually has avoids a dropdown listing every
 * subject LabDraft supports, most of which would return nothing.
 *
 * Deliberately not a `select distinct` — PostgREST cannot express one, and the
 * alternative would be another SQL function. Two narrow columns over one
 * user's rows is a small read, and the RLS predicate keeps it scoped. If a
 * library ever grows large enough for this to matter, it becomes a view.
 */
export async function getFilterFacets(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from("latest_practicals")
    .select("subject, language")
    .is("deleted_at", null);

  if (error) throw error;

  const subjects = new Set<string>();
  const languages = new Set<string>();
  for (const row of data ?? []) {
    const r = row as { subject: string | null; language: string | null };
    if (r.subject) subjects.add(r.subject);
    if (r.language) languages.add(r.language);
  }

  return {
    subjects: [...subjects].sort((a, b) => a.localeCompare(b)),
    languages: [...languages].sort((a, b) => a.localeCompare(b))
  };
}

/** Full record including `generated_result`. Used when opening one practical. */
export async function getPractical(supabase: SupabaseClient, id: string) {
  const { data, error } = await supabase
    .from("saved_practicals")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * Columns describing a revision.
 *
 * Everything needed to render a history timeline and to drive a future diff
 * view (which needs the two version ids and nothing more) — but never
 * `generated_result`. A practical with 30 revisions would otherwise return up
 * to 30 MB to display a list of version numbers.
 */
const REVISION_COLUMNS = [
  "id",
  "version_number",
  "created_at",
  "updated_by",
  "change_summary",
  "title",
  "ai_provider",
  "ai_model",
  "generation_version",
  "prompt_version",
  "deleted_at"
].join(", ");

/** Every revision of a lineage, newest first. Metadata only. */
export async function getVersions(supabase: SupabaseClient, lineageId: string) {
  const { data, error } = await supabase
    .from("saved_practicals")
    .select(REVISION_COLUMNS)
    .or(lineageFilter(lineageId))
    .order("version_number", { ascending: false });

  if (error) throw error;
  return data ?? [];
}

/**
 * The current revision of a lineage, with full content.
 *
 * Exists so a client holding any version id — including a stale one from a
 * cached list — can ask for "whatever is current now" without first fetching
 * the whole revision tree to work out which that is.
 */
export async function getCurrentVersion(supabase: SupabaseClient, lineageId: string) {
  const { data, error } = await supabase
    .from("latest_practicals")
    .select("*")
    .eq("lineage_id", lineageId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * Reverts to an older revision by APPENDING a new one carrying its content.
 *
 * Delegates to restore_practical_version (migration 012): atomic, runs under
 * the caller's own privileges, and never touches a historical row — the
 * revert becomes part of the history rather than erasing part of it.
 */
export async function restoreVersion(
  supabase: SupabaseClient,
  sourceVersionId: string,
  summary?: string | null
) {
  const { data, error } = await supabase.rpc("restore_practical_version", {
    p_source_version_id: sourceVersionId,
    p_summary: summary ?? null
  });

  if (error) throw error;
  return data;
}

/** Resolves any version id to its lineage id, or null when not visible. */
export async function resolveLineage(
  supabase: SupabaseClient,
  id: string
): Promise<string | null> {
  const { data, error } = await supabase
    .from("saved_practicals")
    .select("id, parent_practical_id")
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  return (data.parent_practical_id as string | null) ?? (data.id as string);
}

export async function savePractical(
  supabase: SupabaseClient,
  userId: string,
  input: SavePracticalInput
) {
  if (input.id) {
    const existing = await supabase.from("saved_practicals").select("*").eq("id", input.id).eq("user_id", userId).maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data) return { ...existing.data, newlyCreated: false };
  }
  const { data, error } = await supabase
    .from("saved_practicals")
    .insert({
      ...(input.id ? { id: input.id } : {}),
      user_id: userId,
      lab_type: input.labType,
      title: input.title,
      subject: input.subject,
      language: input.language,
      prompt: input.prompt,
      generated_result: input.generatedResult,
      metadata: input.metadata,
      ai_provider: input.aiProvider,
      ai_model: input.aiModel,
      generation_ms: input.generationMs,
      prompt_version: input.promptVersion,
      generation_version: input.generationVersion,
      updated_by: userId
      // version_number defaults to 1 and parent_practical_id stays null —
      // this row IS the lineage root.
    })
    .select("*")
    .single();

  if (error) {
    // A concurrent duplicate may win between the read and insert. RLS plus
    // the owner filter prevent a conflicting foreign id from being disclosed.
    if (error.code === "23505" && input.id) {
      const existing = await supabase.from("saved_practicals").select("*").eq("id", input.id).eq("user_id", userId).maybeSingle();
      if (!existing.error && existing.data) return { ...existing.data, newlyCreated: false };
    }
    throw error;
  }
  return { ...data, newlyCreated: true };
}

/**
 * Appends a new version (requirement 5).
 *
 * Delegates to `create_practical_version`, which resolves the lineage, locks
 * it, computes the next version number and inserts — atomically, in one
 * statement, under the caller's own privileges. Doing this from here as
 * read-then-write would race: two concurrent edits would both read "latest is
 * v2" and both try to write v3.
 */
export async function updatePractical(
  supabase: SupabaseClient,
  id: string,
  input: UpdatePracticalInput
) {
  const { data, error } = await supabase.rpc("create_practical_version", {
    p_practical_id: id,
    p_title: input.title ?? null,
    p_subject: input.subject ?? null,
    p_language: input.language ?? null,
    p_prompt: input.prompt ?? null,
    p_generated_result: input.generatedResult ?? null,
    p_metadata: input.metadata ?? null
  });

  if (error) throw error;
  return data;
}

/**
 * Favourite / soft delete / restore all apply to the WHOLE lineage.
 *
 * These are properties of "this practical" as the user thinks of it, not of
 * one revision — favouriting v3 and finding v2 unfavourited would be
 * incoherent. Writing them across every row keeps the newest version (the one
 * the list shows) always carrying the correct state, with no join.
 *
 * This is not a violation of the append-only *content* rule: it changes flags,
 * never `generated_result`, and no historical revision's content is rewritten.
 */
async function updateLineage(
  supabase: SupabaseClient,
  lineageId: string,
  patch: Record<string, unknown>
) {
  const { error } = await supabase
    .from("saved_practicals")
    .update(patch)
    .or(lineageFilter(lineageId));

  if (error) throw error;
}

export function setFavorite(supabase: SupabaseClient, lineageId: string, isFavorite: boolean) {
  return updateLineage(supabase, lineageId, { is_favorite: isFavorite });
}

export function softDelete(supabase: SupabaseClient, lineageId: string) {
  return updateLineage(supabase, lineageId, { deleted_at: new Date().toISOString() });
}

export function restore(supabase: SupabaseClient, lineageId: string) {
  return updateLineage(supabase, lineageId, { deleted_at: null });
}

/** Fire-and-forget: opening a practical should not fail if this write does. */
export async function touchLastOpened(supabase: SupabaseClient, lineageId: string) {
  try {
    await updateLineage(supabase, lineageId, { last_opened_at: new Date().toISOString() });
  } catch {
    /* non-essential */
  }
}
