-- ============================================================================
-- 011 — Support for the saved-practicals API: search, lineage, versioning
-- ============================================================================
--
-- Additive. Adds the indexes the list endpoint needs to stay cheap, the
-- integrity constraint that makes versioning race-proof, and the one
-- operation that cannot be expressed as a single statement.
-- ============================================================================

-- ─────────────────────────────────────────────────────────────────────────
-- Full-text search
-- ─────────────────────────────────────────────────────────────────────────
--
-- A generated tsvector column rather than pg_trgm. Both would work on
-- Supabase, but pg_trgm is an extension and is NOT available in PGlite, which
-- is what `npm run test:db` uses to verify these migrations against real
-- Postgres. Choosing the core-Postgres option keeps search inside the
-- verified surface instead of shipping a feature no test can exercise.
--
-- The `simple` dictionary, not `english`: no stemming, so prefix matching
-- behaves predictably. The searchable fields are titles, subject names and
-- language names — mostly proper nouns, where stemming ("Java" -> "java",
-- but also "Operating" -> "oper") helps less than it confuses.
--
-- STORED, so the vector is computed on write and the read path does no work.
alter table public.saved_practicals
  add column search_vector tsvector
  generated always as (
    to_tsvector(
      'simple',
      coalesce(title, '') || ' ' || coalesce(subject, '') || ' ' || coalesce(language, '')
    )
  ) stored;

comment on column public.saved_practicals.search_vector is
  'Generated FTS vector over title + subject + language, simple dictionary. '
  'Queried with to_tsquery(...:*) for prefix matching.';

create index saved_practicals_search_idx
  on public.saved_practicals using gin (search_vector);

-- ─────────────────────────────────────────────────────────────────────────
-- Lineage identity
-- ─────────────────────────────────────────────────────────────────────────
--
-- A practical's lineage is `coalesce(parent_practical_id, id)`: the original's
-- own id for an original, and the original's id for every revision of it.
-- Both the list query (which shows only the newest version of each lineage)
-- and version numbering are expressed in terms of it, so it gets an index.
--
-- UNIQUE is the important part. Versioning would otherwise be a read-then-
-- write race: two concurrent updates both read "current max is 2" and both
-- insert version 3, silently forking the history. The unique index makes that
-- physically impossible — the second insert fails and the caller retries —
-- which is a stronger guarantee than the advisory lock in
-- create_practical_version() below, and holds even if a future code path
-- forgets to take it.
--
-- Not partial on deleted_at: a soft-deleted revision still occupies its
-- version number, and reusing it after a restore would corrupt the history.
create unique index saved_practicals_lineage_version_key
  on public.saved_practicals ((coalesce(parent_practical_id, id)), version_number);

-- ─────────────────────────────────────────────────────────────────────────
-- Latest-version view
-- ─────────────────────────────────────────────────────────────────────────
--
-- The library lists one entry per practical, not one per revision. Expressing
-- that as a view lets the API filter, sort and paginate it with ordinary
-- PostgREST query parameters instead of hand-writing SQL per sort option.
--
-- `security_invoker = on` (PG15+) is the load-bearing part, for two reasons:
--
--   1. Correctness. Without it the view executes as its owner, and the base
--      table's RLS would be evaluated against the OWNER rather than the
--      caller — every user would see every user's practicals. A view over an
--      RLS-protected table is a classic way to accidentally build exactly
--      that hole.
--   2. Performance. With it, the RLS predicate (user_id = auth.uid()) is
--      applied during the base table scan, so DISTINCT ON runs over one
--      user's handful of rows. Filtering after the DISTINCT ON instead would
--      mean de-duplicating the entire table on every list request.
--
-- Soft-deleted rows are NOT excluded here: the trash view needs them, and a
-- second near-identical view would be one more thing to keep in step. The API
-- filters on deleted_at explicitly.
create view public.latest_practicals
with (security_invoker = on)
as
select distinct on (coalesce(sp.parent_practical_id, sp.id))
  sp.*,
  coalesce(sp.parent_practical_id, sp.id) as lineage_id
from public.saved_practicals sp
order by coalesce(sp.parent_practical_id, sp.id), sp.version_number desc;

comment on view public.latest_practicals is
  'Newest version of each practical lineage. security_invoker so the base '
  'table''s RLS applies to the CALLER — without it every user would see every '
  'row, and the de-duplication would run over the whole table.';

grant select on public.latest_practicals to authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────────────
-- Versioned update
-- ─────────────────────────────────────────────────────────────────────────
--
-- The only practical operation that is not a single statement, and therefore
-- the only one that needs a function to be atomic (requirement 3). Everything
-- else the API does — save, favourite, soft delete, restore — is one INSERT or
-- one UPDATE, which Postgres already executes atomically.
--
-- SECURITY INVOKER (the default, stated here for the reader): this runs with
-- the caller's privileges, so RLS applies exactly as it would to a direct
-- statement. A SECURITY DEFINER function would bypass RLS and force ownership
-- to be re-checked by hand inside — more code, and one forgotten check away
-- from letting anyone version anyone else's practical.
--
-- Requirement 5: this INSERTS a new row. It never updates the previous
-- version, so history is append-only from the caller's perspective.
create or replace function public.create_practical_version(
  p_practical_id uuid,
  p_title text default null,
  p_subject text default null,
  p_language text default null,
  p_prompt text default null,
  p_generated_result jsonb default null,
  p_metadata jsonb default null
)
returns public.saved_practicals
language plpgsql
set search_path = ''
as $$
declare
  lineage uuid;
  latest public.saved_practicals;
  created public.saved_practicals;
begin
  -- Resolve the lineage from whichever version the caller referenced. RLS
  -- means a row belonging to someone else is simply not visible, so this
  -- returns nothing and the caller gets "not found" rather than a hint that
  -- the id exists.
  select coalesce(sp.parent_practical_id, sp.id)
    into lineage
  from public.saved_practicals sp
  where sp.id = p_practical_id;

  if lineage is null then
    raise exception 'practical not found' using errcode = 'no_data_found';
  end if;

  -- FOR UPDATE serialises concurrent versioning of the same lineage. The
  -- unique index above is the real guarantee; this lock just turns a
  -- constraint violation into a wait, so the common case does not surface as
  -- an error the client has to retry.
  select *
    into latest
  from public.saved_practicals sp
  where coalesce(sp.parent_practical_id, sp.id) = lineage
    and sp.deleted_at is null
  order by sp.version_number desc
  limit 1
  for update;

  if latest.id is null then
    raise exception 'practical not found' using errcode = 'no_data_found';
  end if;

  -- Unsupplied fields carry forward from the previous version, so a partial
  -- update does not blank out the rest of the practical.
  insert into public.saved_practicals (
    user_id, lab_type, title, subject, language, prompt,
    generated_result, metadata, is_favorite, visibility,
    version_number, parent_practical_id, updated_by,
    ai_provider, ai_model, generation_ms, generation_tokens,
    prompt_version, generation_version, branding_version, watermark_version
  )
  values (
    latest.user_id,
    latest.lab_type,
    coalesce(p_title, latest.title),
    coalesce(p_subject, latest.subject),
    coalesce(p_language, latest.language),
    coalesce(p_prompt, latest.prompt),
    coalesce(p_generated_result, latest.generated_result),
    coalesce(p_metadata, latest.metadata),
    latest.is_favorite,
    latest.visibility,
    latest.version_number + 1,
    lineage,
    auth.uid(),
    latest.ai_provider,
    latest.ai_model,
    latest.generation_ms,
    latest.generation_tokens,
    latest.prompt_version,
    latest.generation_version,
    latest.branding_version,
    latest.watermark_version
  )
  returning * into created;

  return created;
end;
$$;

comment on function public.create_practical_version is
  'Appends a new version of a practical lineage. SECURITY INVOKER, so RLS '
  'confines it to the caller''s own rows. Never mutates the previous version.';

-- Callable by signed-in users; RLS is what limits what they can reach.
grant execute on function public.create_practical_version(
  uuid, text, text, text, text, jsonb, jsonb
) to authenticated, service_role;
