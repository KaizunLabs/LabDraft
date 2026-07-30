-- ============================================================================
-- 001 — Auth foundation: enums, helper functions, shared triggers
-- ============================================================================
--
-- Creates the shared vocabulary every later migration depends on. Nothing in
-- here touches user data, so it is safe to apply first and to roll back last.
--
-- Design note on helper functions: none of them read from public.profiles.
-- A policy on profiles that calls a function which itself selects from
-- profiles causes infinite RLS recursion, which Postgres reports as a
-- confusing "stack depth exceeded" at query time rather than at migration
-- time. Every helper here derives its answer from the request JWT instead,
-- which is recursion-free by construction.
-- ============================================================================

-- ─────────────────────────────────────────────────────────────────────────
-- Roles
-- ─────────────────────────────────────────────────────────────────────────
--
-- 'guest' exists so the type is total and application code can name the
-- unauthenticated tier, but it is never stored: a guest is definitionally a
-- user with no row in profiles. Every real row is 'student' or above.
create type public.user_role as enum ('guest', 'student', 'premium', 'admin');

comment on type public.user_role is
  'Access tier. guest = no account (never persisted); student = signed in; '
  'premium = paid; admin = staff. Only service-role code may change a row''s role.';

-- ─────────────────────────────────────────────────────────────────────────
-- Lab types
-- ─────────────────────────────────────────────────────────────────────────
--
-- Deliberately an enum rather than free text so a typo cannot silently
-- create a new category. New lab types are added with ALTER TYPE ... ADD
-- VALUE, which is additive and non-destructive.
create type public.lab_type as enum ('programming', 'general', 'code_studio');

comment on type public.lab_type is
  'Which generator produced a saved practical. Extend with ALTER TYPE ... ADD VALUE.';

-- ─────────────────────────────────────────────────────────────────────────
-- Subscription state
-- ─────────────────────────────────────────────────────────────────────────
create type public.subscription_status as enum (
  'active', 'trialing', 'past_due', 'canceled', 'incomplete', 'expired'
);

comment on type public.subscription_status is
  'Mirrors the states common to Stripe/Razorpay/Paddle so the billing '
  'provider can change without a schema migration.';

-- ─────────────────────────────────────────────────────────────────────────
-- Audit event vocabulary
-- ─────────────────────────────────────────────────────────────────────────
--
-- An enum, not text: audit logs are only useful if the event names are
-- consistent, and a free-text column drifts ("login", "log_in", "LOGIN")
-- until querying it becomes guesswork.
create type public.audit_event as enum (
  'login',
  'logout',
  'login_failed',
  'password_reset_requested',
  'password_reset_completed',
  'practical_saved',
  'practical_deleted',
  'export_pdf',
  'export_docx',
  'role_changed',
  'subscription_created',
  'subscription_updated',
  'subscription_canceled'
);

comment on type public.audit_event is
  'Closed set of auditable actions. Add values with ALTER TYPE ... ADD VALUE.';

-- ─────────────────────────────────────────────────────────────────────────
-- Helper: role claim from the request JWT
-- ─────────────────────────────────────────────────────────────────────────
--
-- Reads app_metadata.role, which only the auth server can write.
-- user_metadata is user-writable and must never be consulted for an
-- authorization decision.
--
-- Returns '' rather than NULL when there is no JWT (e.g. during a migration
-- or a direct psql session) so callers can compare with = without worrying
-- about NULL propagation silently making a policy permissive.
create or replace function public.jwt_role()
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb
      -> 'app_metadata' ->> 'role',
    ''
  );
$$;

comment on function public.jwt_role() is
  'Role claim from app_metadata in the request JWT. Never reads user_metadata '
  '(user-writable). Recursion-free: touches no table, so it is safe inside an '
  'RLS policy on any table including profiles.';

-- ─────────────────────────────────────────────────────────────────────────
-- Helper: is the caller an admin?
-- ─────────────────────────────────────────────────────────────────────────
--
-- IMPORTANT OPERATIONAL CONTRACT: because this reads the JWT rather than
-- profiles.role, granting admin requires the service-role code to ALSO write
-- app_metadata.role via the Supabase Admin API. Updating profiles.role alone
-- grants nothing until the user's next token refresh. That is deliberate —
-- it keeps admin checks recursion-free and makes privilege escalation
-- require two separate privileged writes rather than one table update.
create or replace function public.is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select public.jwt_role() = 'admin';
$$;

comment on function public.is_admin() is
  'True when the request JWT carries app_metadata.role = admin. Requires '
  'app_metadata to be kept in sync with profiles.role by service-role code.';

-- ─────────────────────────────────────────────────────────────────────────
-- Helper: shared updated_at trigger
-- ─────────────────────────────────────────────────────────────────────────
--
-- Set server-side rather than trusted from the client, so a client cannot
-- backdate a row to defeat ordering or cache logic.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

comment on function public.set_updated_at() is
  'BEFORE UPDATE trigger. Stamps updated_at server-side; never trusts a '
  'client-supplied value.';
