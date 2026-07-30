-- ============================================================================
-- ROLLBACK 003 — user_settings + signup trigger
-- ============================================================================
--
-- Drops the signup trigger as well, since it was created here.
--
-- IMPORTANT: after this runs, new signups no longer get a profile row. If you
-- are rolling back 003 but keeping 002 (profiles), the application will have
-- authenticated users with no profile. Either roll back 002 as well, or
-- re-create a trigger that inserts into profiles only.
-- ============================================================================

drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();

drop trigger if exists user_settings_set_updated_at on public.user_settings;

drop policy if exists "user_settings_select_own" on public.user_settings;
drop policy if exists "user_settings_insert_own" on public.user_settings;
drop policy if exists "user_settings_update_own" on public.user_settings;
drop policy if exists "user_settings_delete_own" on public.user_settings;

drop table if exists public.user_settings;
