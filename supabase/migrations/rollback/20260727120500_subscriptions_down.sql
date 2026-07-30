-- ============================================================================
-- ROLLBACK 006 — subscriptions
-- ============================================================================
-- DESTRUCTIVE: drops billing state. Back up before running on a database
-- with paying users; this table is the record of what they paid for.
-- ============================================================================

drop trigger if exists subscriptions_set_updated_at on public.subscriptions;

drop policy if exists "subscriptions_select_own" on public.subscriptions;
drop policy if exists "subscriptions_select_admin" on public.subscriptions;

drop index if exists public.subscriptions_user_id_idx;
drop index if exists public.subscriptions_external_id_key;
drop index if exists public.subscriptions_one_active_per_user;
drop index if exists public.subscriptions_period_end_idx;

drop table if exists public.subscriptions;
