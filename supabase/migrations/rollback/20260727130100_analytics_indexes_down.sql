-- ============================================================================
-- ROLLBACK 010 — analytics indexes
-- ============================================================================
--
-- Non-destructive: indexes hold no data of their own. Dropping them only
-- makes the corresponding aggregate queries slower.
--
-- Must run BEFORE rollback 009, which drops the columns some of these index.
-- ============================================================================

drop index if exists public.saved_practicals_subject_idx;
drop index if exists public.saved_practicals_language_idx;
drop index if exists public.saved_practicals_created_at_idx;
drop index if exists public.saved_practicals_ai_provider_model_idx;
drop index if exists public.saved_practicals_generation_ms_idx;
drop index if exists public.profiles_last_login_idx;
drop index if exists public.profiles_created_at_idx;
drop index if exists public.usage_counters_daily_totals_idx;
