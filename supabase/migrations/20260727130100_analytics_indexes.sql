-- ============================================================================
-- 010 — Aggregate-friendly indexes for future dashboards
-- ============================================================================
--
-- Requirement 6: prepare for dashboards (most generated subjects, language
-- popularity, daily usage, active users) WITHOUT storing analytics yet.
--
-- ── An honest note on what indexes can and cannot do ─────────────────────
--
-- A btree index does not make an unfiltered `GROUP BY subject` over the whole
-- table fast. Postgres still has to visit every row to count them; the index
-- helps only by allowing an index-only scan, which reads a narrower structure
-- than the heap. That is a real win — often several times faster — but it is
-- a constant factor, not a change in complexity.
--
-- So these indexes make the dashboards *viable* at the scale LabDraft is at
-- and will be at for a long time. They do not make them free. Once
-- saved_practicals is in the millions, the right answer is a nightly rollup
-- table or a materialised view refreshed on a schedule — at which point these
-- indexes serve the rollup job instead of the dashboard. That is the intended
-- migration path and it needs no schema redesign.
--
-- Every index below is partial (excluding soft-deleted rows), because a
-- dashboard should never count deleted work, and excluding it at the index
-- level is strictly better than filtering after the fact.
-- ============================================================================

-- ─────────────────────────────────────────────────────────────────────────
-- "Most generated subjects"
-- ─────────────────────────────────────────────────────────────────────────
--
-- Single-column so `GROUP BY subject` can run as an index-only scan. The
-- values arrive pre-sorted, which also lets the planner use a grouping
-- strategy that needs no sort step and no hash table.
create index saved_practicals_subject_idx
  on public.saved_practicals (subject)
  where deleted_at is null and subject is not null;

-- ─────────────────────────────────────────────────────────────────────────
-- "Language popularity"
-- ─────────────────────────────────────────────────────────────────────────
--
-- Same shape. Note this column also holds Code Studio's joined technology
-- stack strings (see lib/technologies.ts), so a popularity dashboard must
-- split on STACK_SEPARATOR before counting, or stacks will read as their own
-- distinct "languages".
create index saved_practicals_language_idx
  on public.saved_practicals (language)
  where deleted_at is null and language is not null;

-- ─────────────────────────────────────────────────────────────────────────
-- "Daily usage" — global, not per-user
-- ─────────────────────────────────────────────────────────────────────────
--
-- Migration 005's index leads with user_id, which cannot serve a query that
-- has no user predicate. This one indexes created_at alone so a date-range
-- rollup ("generations per day, last 30 days") is a range scan.
create index saved_practicals_created_at_idx
  on public.saved_practicals (created_at)
  where deleted_at is null;

-- ─────────────────────────────────────────────────────────────────────────
-- AI provider / model analytics
-- ─────────────────────────────────────────────────────────────────────────
--
-- Supports both "which provider served most generations" and the debugging
-- question that matters more: "did quality drop after we switched models?".
-- Composite with provider first, since provider is the coarser grouping and
-- a prefix scan on it alone is the common case.
create index saved_practicals_ai_provider_model_idx
  on public.saved_practicals (ai_provider, ai_model)
  where deleted_at is null and ai_provider is not null;

-- Latency regression tracking: p50/p95 generation time over a window.
create index saved_practicals_generation_ms_idx
  on public.saved_practicals (created_at, generation_ms)
  where deleted_at is null and generation_ms is not null;

-- ─────────────────────────────────────────────────────────────────────────
-- "Active users"
-- ─────────────────────────────────────────────────────────────────────────
--
-- DAU/WAU/MAU is a range scan over last_login. Partial because a profile
-- that has never logged in cannot be active, and excluding those keeps the
-- index proportional to the engaged population rather than to signups.
create index profiles_last_login_idx
  on public.profiles (last_login desc)
  where last_login is not null;

-- Cohort analysis ("how many signed up each week").
create index profiles_created_at_idx
  on public.profiles (created_at);

-- ─────────────────────────────────────────────────────────────────────────
-- Aggregate usage across all users
-- ─────────────────────────────────────────────────────────────────────────
--
-- usage_counters already has (usage_date) from migration 004, which serves
-- the date-range scan. This adds the counter columns so a daily totals query
-- ("sum of generations per day") can be satisfied index-only, without
-- touching the heap at all.
create index usage_counters_daily_totals_idx
  on public.usage_counters (usage_date, generations, code_studio_runs, exports_pdf, exports_docx);

-- ─────────────────────────────────────────────────────────────────────────
-- Not included, deliberately
-- ─────────────────────────────────────────────────────────────────────────
--
-- * No rollup/aggregate tables. Requirement 6 says prepare, not store, and an
--   empty rollup table with no job to fill it is worse than none — it looks
--   authoritative while being wrong.
-- * No BRIN index on audit_logs.created_at. BRIN is the right choice for a
--   large append-only table ordered by time and would be far smaller than the
--   btree already there, but swapping them is a decision to make with real
--   row counts in hand, not speculatively.
-- * No index on saved_practicals.title. Text search wants a GIN index over a
--   tsvector, which is a different feature with its own column and trigger —
--   worth doing properly when search is actually built.
