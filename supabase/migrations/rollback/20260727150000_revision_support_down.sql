-- ============================================================================
-- ROLLBACK 012 — revision support
-- ============================================================================
--
-- Must run BEFORE rollback 011 (which drops the function this one sits
-- alongside) and 009 (which drops the version columns it reads).
--
-- ── One deliberate incompleteness ───────────────────────────────────────
--
-- The four values added to public.audit_event are NOT removed. PostgreSQL
-- cannot drop a value from an enum; the only way to remove one is to build a
-- replacement type, cast every dependent column to it, and drop the original.
-- That cast fails for any audit_logs row already using a removed value — and
-- audit_logs is append-only by design, so deleting those rows to make the
-- cast succeed would destroy security evidence to satisfy a schema rollback.
--
-- Leaving the values in place is harmless: an unused enum value costs nothing
-- and reapplying migration 012 is a no-op thanks to IF NOT EXISTS. The
-- alternative trades real data for cosmetic tidiness.
-- ============================================================================

drop function if exists public.restore_practical_version(uuid, text);

alter table public.saved_practicals
  drop constraint if exists saved_practicals_change_summary_length;

alter table public.saved_practicals
  drop column if exists change_summary;
