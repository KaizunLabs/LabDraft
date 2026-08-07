-- ============================================================================
-- ROLLBACK 014 — Subject catalog
-- ============================================================================
-- DESTRUCTIVE, but asymmetrically so. Dropping public.subjects discards the
-- global seeded catalog (recoverable — re-run the migration) AND every custom
-- subject users have added since (NOT recoverable, and not stored anywhere
-- else). Back up public.subjects before running this.
--
-- Saved practicals are unaffected: saved_practicals.subject is a text column,
-- not a foreign key into this catalog, precisely so that the catalog can be
-- reshaped without touching a user's existing work.
-- ============================================================================

drop trigger if exists subjects_set_updated_at on public.subjects;
drop trigger if exists subject_branches_set_updated_at on public.subject_branches;

drop policy if exists "subjects_select_global" on public.subjects;
drop policy if exists "subjects_select_own" on public.subjects;
drop policy if exists "subjects_insert_own" on public.subjects;
drop policy if exists "subjects_update_own" on public.subjects;
drop policy if exists "subjects_delete_own" on public.subjects;

drop policy if exists "subject_branches_select_all" on public.subject_branches;

drop index if exists public.subjects_global_name_key;
drop index if exists public.subjects_user_name_key;
drop index if exists public.subjects_global_catalog_idx;
drop index if exists public.subjects_user_catalog_idx;
drop index if exists public.subject_branches_lab_type_idx;

-- subjects first: it holds the FK into subject_branches.
drop table if exists public.subjects;
drop table if exists public.subject_branches;
