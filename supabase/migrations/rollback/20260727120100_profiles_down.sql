-- ============================================================================
-- ROLLBACK 002 — profiles
-- ============================================================================
--
-- DESTRUCTIVE for profile data. Deliberately does NOT touch auth.users:
-- accounts belong to Supabase Auth, not to these migrations, so a schema
-- rollback must never delete anyone's ability to log in.
--
-- Consequence: after this runs, existing users can still authenticate but
-- have no profile row. Re-applying 002 and 003 will not backfill them —
-- the signup trigger only fires on INSERT into auth.users. Backfill with:
--
--   insert into public.profiles (id, email, provider, role)
--   select id, email, raw_app_meta_data ->> 'provider', 'student'
--   from auth.users
--   on conflict (id) do nothing;
-- ============================================================================

drop trigger if exists profiles_guard_privileged_columns on public.profiles;
drop trigger if exists profiles_set_updated_at on public.profiles;

drop function if exists public.profiles_guard_privileged_columns();

drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_select_admin" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;

drop index if exists public.profiles_email_lower_idx;
drop index if exists public.profiles_role_idx;

drop table if exists public.profiles;
