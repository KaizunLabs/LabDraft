-- ============================================================================
-- 013 — Library support
-- ============================================================================
--
-- Additive. One audit value and one index, both driven by the library UI.
-- ============================================================================

-- ─────────────────────────────────────────────────────────────────────────
-- Audit vocabulary
-- ─────────────────────────────────────────────────────────────────────────
--
-- Opening a practical is worth recording (requirement 5): it is the signal
-- that distinguishes "someone read my work" from "someone changed it" when a
-- user reviews their own activity, and it is the only event that fires on a
-- pure read.
--
-- Note the volume difference — opens will outnumber every other event
-- combined, since a user opens far more often than they save. The retention
-- question that docs/DATABASE.md already flags becomes more pressing once
-- this is live; audit_logs has no pruning job.
alter type public.audit_event add value if not exists 'practical_opened';

-- ─────────────────────────────────────────────────────────────────────────
-- Alphabetical sort
-- ─────────────────────────────────────────────────────────────────────────
--
-- The library offers "Name (A-Z)". Without an index that is a full sort of
-- the user's rows on every page view.
--
-- Indexed on `title` directly, NOT lower(title). PostgREST orders by the
-- column, and an index on an expression the query never uses would be dead
-- weight — the planner cannot match `order by title` to an index on
-- `lower(title)`.
--
-- Case handling therefore comes from the column's collation rather than from
-- the query. Supabase databases are created with en_US.UTF-8, whose primary
-- sort weight ignores case, so "apple" correctly precedes "Zebra". Under a C
-- collation the ordering would be ASCII-ordered instead (all uppercase
-- first); that is a cosmetic difference in one sort option, and paying for a
-- second generated column to avoid it is not worth the write cost.
--
-- Leading with user_id so the index is scoped per user, matching how RLS
-- already narrows the scan.
create index saved_practicals_user_title_idx
  on public.saved_practicals (user_id, title)
  where deleted_at is null;
