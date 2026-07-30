-- ============================================================================
-- ROLLBACK 009 — saved_practicals versioning / metadata
-- ============================================================================
--
-- DESTRUCTIVE for the new columns: dropping them discards every recorded
-- revision link, AI provenance record and branding version. The base rows
-- themselves survive.
--
-- Restores the owner DELETE policy that 009 withdrew, so behaviour returns to
-- exactly what migration 005 established.
-- ============================================================================

drop trigger if exists saved_practicals_set_updated_by on public.saved_practicals;
drop function if exists public.saved_practicals_set_updated_by();

drop index if exists public.saved_practicals_lineage_idx;
drop index if exists public.saved_practicals_last_opened_idx;
drop index if exists public.saved_practicals_visibility_idx;

alter table public.saved_practicals
  drop constraint if exists saved_practicals_version_positive,
  drop constraint if exists saved_practicals_generation_ms_non_negative,
  drop constraint if exists saved_practicals_generation_tokens_non_negative,
  drop constraint if exists saved_practicals_generated_by_check,
  drop constraint if exists saved_practicals_parent_not_self;

alter table public.saved_practicals
  drop column if exists version_number,
  drop column if exists parent_practical_id,
  drop column if exists updated_by,
  drop column if exists last_opened_at,
  drop column if exists visibility,
  drop column if exists ai_provider,
  drop column if exists ai_model,
  drop column if exists generation_ms,
  drop column if exists generation_tokens,
  drop column if exists prompt_version,
  drop column if exists generation_version,
  drop column if exists generated_by,
  drop column if exists branding_version,
  drop column if exists watermark_version;

drop type if exists public.practical_visibility;

-- Restore the pre-009 delete behaviour.
grant delete on public.saved_practicals to authenticated;

create policy "saved_practicals_delete_own"
  on public.saved_practicals for delete
  to authenticated
  using ((select auth.uid()) = user_id);
