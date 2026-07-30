-- ============================================================================
-- ROLLBACK 004 — usage_counters
-- ============================================================================
-- DESTRUCTIVE: drops quota history. Losing it resets everyone's daily usage,
-- which is permissive rather than restrictive — worth knowing before running
-- this on production.
-- ============================================================================

drop trigger if exists usage_counters_set_updated_at on public.usage_counters;

drop function if exists public.increment_usage(
  uuid, integer, integer, integer, integer, integer
);

drop policy if exists "usage_counters_select_own" on public.usage_counters;
drop policy if exists "usage_counters_select_admin" on public.usage_counters;

drop index if exists public.usage_counters_usage_date_idx;

drop table if exists public.usage_counters;
