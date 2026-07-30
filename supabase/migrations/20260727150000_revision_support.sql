-- ============================================================================
-- 012 — First-class revision support
-- ============================================================================
--
-- Additive. Adds the one column revisions were missing, the audit vocabulary
-- for the actions that were previously logged under a borrowed event name,
-- and the restore-a-revision operation.
-- ============================================================================

-- ─────────────────────────────────────────────────────────────────────────
-- Change summary
-- ─────────────────────────────────────────────────────────────────────────
--
-- A short human label for what a revision changed ("Restored from v2",
-- "Regenerated output"). Nullable: most revisions are ordinary edits with
-- nothing worth saying, and forcing a summary would produce noise rather than
-- signal.
--
-- Deliberately NOT a computed diff. Storing a diff would duplicate content
-- that already exists in both revisions and go stale if either is ever
-- rewritten; a future diff endpoint computes it from the two payloads on
-- demand instead.
alter table public.saved_practicals
  add column change_summary text;

alter table public.saved_practicals
  add constraint saved_practicals_change_summary_length
    check (change_summary is null or length(change_summary) <= 300);

comment on column public.saved_practicals.change_summary is
  'Optional human label for what this revision changed. Never a stored diff — '
  'diffs are computed from the two payloads on demand.';

-- ─────────────────────────────────────────────────────────────────────────
-- Audit vocabulary
-- ─────────────────────────────────────────────────────────────────────────
--
-- Favourite and restore were previously recorded as `practical_saved` with a
-- metadata discriminator, because the enum had no better value. That works but
-- it makes the log awkward to query — "how many restores this week" becomes a
-- JSON predicate instead of an index-backed equality. These are the values
-- those actions should always have had.
--
-- ALTER TYPE ... ADD VALUE is additive and irreversible in the sense that
-- Postgres cannot drop an enum value; the rollback recreates the type without
-- them, which is why it must run after the dependent column is gone.
alter type public.audit_event add value if not exists 'practical_restored';
alter type public.audit_event add value if not exists 'practical_favorited';
alter type public.audit_event add value if not exists 'practical_unfavorited';
alter type public.audit_event add value if not exists 'revision_restored';

-- ─────────────────────────────────────────────────────────────────────────
-- Restore a revision
-- ─────────────────────────────────────────────────────────────────────────
--
-- Reverting to an older revision APPENDS a new one carrying the old content.
-- It does not move a pointer, delete the revisions in between, or rewrite the
-- target — "undo" is itself an event in the history, and a user who reverts
-- and then changes their mind can revert the revert (requirement 7).
--
--   v1  v2  v3            restore v1  ->   v1  v2  v3  v4(= v1's content)
--
-- SECURITY INVOKER, like create_practical_version: RLS confines it to the
-- caller's own lineages, so no hand-written ownership check is needed and
-- none can be forgotten.
create or replace function public.restore_practical_version(
  p_source_version_id uuid,
  p_summary text default null
)
returns public.saved_practicals
language plpgsql
set search_path = ''
as $$
declare
  source public.saved_practicals;
  lineage uuid;
  latest public.saved_practicals;
  created public.saved_practicals;
begin
  -- Invisible under RLS when it belongs to someone else, so the caller gets
  -- "not found" rather than confirmation that the id exists.
  select * into source
  from public.saved_practicals sp
  where sp.id = p_source_version_id;

  if source.id is null then
    raise exception 'revision not found' using errcode = 'no_data_found';
  end if;

  lineage := coalesce(source.parent_practical_id, source.id);

  -- Serialises against a concurrent edit to the same lineage; the unique
  -- index on (lineage, version_number) from migration 011 is the hard
  -- guarantee behind it.
  select * into latest
  from public.saved_practicals sp
  where coalesce(sp.parent_practical_id, sp.id) = lineage
  order by sp.version_number desc
  limit 1
  for update;

  insert into public.saved_practicals (
    user_id, lab_type, title, subject, language, prompt,
    generated_result, metadata, is_favorite, visibility,
    version_number, parent_practical_id, updated_by, change_summary,
    ai_provider, ai_model, generation_ms, generation_tokens,
    prompt_version, generation_version, branding_version, watermark_version
  )
  values (
    source.user_id,
    source.lab_type,
    source.title,
    source.subject,
    source.language,
    source.prompt,
    source.generated_result,
    source.metadata,
    -- Favourite and visibility are properties of the practical as a whole,
    -- not of a revision, so they come from the CURRENT state rather than
    -- being rolled back along with the content.
    latest.is_favorite,
    latest.visibility,
    latest.version_number + 1,
    lineage,
    auth.uid(),
    coalesce(p_summary, 'Restored from version ' || source.version_number),
    -- Provenance describes which model produced this content, so it travels
    -- with the content rather than being re-stamped as new.
    source.ai_provider,
    source.ai_model,
    source.generation_ms,
    source.generation_tokens,
    source.prompt_version,
    source.generation_version,
    source.branding_version,
    source.watermark_version
  )
  returning * into created;

  return created;
end;
$$;

comment on function public.restore_practical_version is
  'Appends a new revision carrying an older revision''s content. Never '
  'modifies or removes historical rows — the revert is itself an event.';

grant execute on function public.restore_practical_version(uuid, text)
  to authenticated, service_role;
