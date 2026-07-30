-- ============================================================================
-- ROLLBACK 011 — practical API support
-- ============================================================================
--
-- Non-destructive with one caveat: dropping `search_vector` discards a derived
-- column only. It is regenerated in full if migration 011 is reapplied, since
-- it is computed from title/subject/language rather than stored independently.
--
-- Must run BEFORE rollback 009, which drops parent_practical_id and
-- version_number — the columns the unique index below is built on.
-- ============================================================================

drop view if exists public.latest_practicals;

drop function if exists public.create_practical_version(
  uuid, text, text, text, text, jsonb, jsonb
);

drop index if exists public.saved_practicals_lineage_version_key;
drop index if exists public.saved_practicals_search_idx;

alter table public.saved_practicals
  drop column if exists search_vector;
