-- ============================================================================
-- ROLLBACK 005 — saved_practicals
-- ============================================================================
-- DESTRUCTIVE: drops every saved practical, including soft-deleted rows that
-- users may still expect to recover. Back up first.
-- ============================================================================

drop trigger if exists saved_practicals_set_updated_at on public.saved_practicals;

drop policy if exists "saved_practicals_select_own" on public.saved_practicals;
drop policy if exists "saved_practicals_insert_own" on public.saved_practicals;
drop policy if exists "saved_practicals_update_own" on public.saved_practicals;
drop policy if exists "saved_practicals_delete_own" on public.saved_practicals;

drop index if exists public.saved_practicals_user_recent_idx;
drop index if exists public.saved_practicals_user_favorites_idx;
drop index if exists public.saved_practicals_user_lab_type_idx;
drop index if exists public.saved_practicals_deleted_at_idx;

drop table if exists public.saved_practicals;
