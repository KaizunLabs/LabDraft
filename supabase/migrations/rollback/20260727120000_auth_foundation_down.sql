-- ============================================================================
-- ROLLBACK 001 — enums, helpers, shared triggers
-- ============================================================================
--
-- Must run LAST. Postgres refuses to drop a type that any column still
-- depends on, so if one of these DROP TYPE statements errors, a table from a
-- later migration is still present and should be rolled back first. That
-- refusal is a safety net — do not add CASCADE to work around it, because
-- CASCADE would silently drop the dependent columns.
-- ============================================================================

drop function if exists public.set_updated_at();
drop function if exists public.is_admin();
drop function if exists public.jwt_role();

drop type if exists public.audit_event;
drop type if exists public.subscription_status;
drop type if exists public.lab_type;
drop type if exists public.user_role;
