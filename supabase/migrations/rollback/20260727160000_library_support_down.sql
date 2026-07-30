-- ============================================================================
-- ROLLBACK 013 — library support
-- ============================================================================
--
-- The 'practical_opened' enum value is NOT removed, for the same reason as
-- rollback 012: PostgreSQL cannot drop an enum value, and the only route to
-- removing one requires casting audit_logs rows that may already use it —
-- which would mean deleting append-only security evidence to satisfy a schema
-- rollback. An unused enum value is harmless.
-- ============================================================================

drop index if exists public.saved_practicals_user_title_idx;
