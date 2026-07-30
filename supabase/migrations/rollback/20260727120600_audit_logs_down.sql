-- ============================================================================
-- ROLLBACK 007 — audit_logs
-- ============================================================================
--
-- DESTRUCTIVE: drops the security audit trail. Back it up first if this
-- database has served real traffic.
--
-- The append-only triggers must be dropped before the table, otherwise the
-- DELETE-rejecting trigger interferes with the drop.
-- ============================================================================

drop trigger if exists audit_logs_no_update on public.audit_logs;
drop trigger if exists audit_logs_no_delete on public.audit_logs;

drop function if exists public.record_audit_event(
  public.audit_event, uuid, text, inet, text, text, jsonb
);
drop function if exists public.audit_logs_reject_mutation();

drop policy if exists "audit_logs_select_own" on public.audit_logs;
drop policy if exists "audit_logs_select_admin" on public.audit_logs;

drop index if exists public.audit_logs_user_recent_idx;
drop index if exists public.audit_logs_event_recent_idx;
drop index if exists public.audit_logs_created_at_idx;
drop index if exists public.audit_logs_ip_idx;

drop table if exists public.audit_logs;
