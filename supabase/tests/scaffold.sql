-- ============================================================================
-- Supabase scaffolding for local migration verification
-- ============================================================================
--
-- Recreates the parts of a Supabase project that the migrations depend on but
-- do not create themselves: the auth and storage schemas, the three Postgres
-- roles PostgREST switches between, and the helper functions RLS policies
-- call.
--
-- This is NOT a Supabase emulator. It is the minimum surface the migrations
-- touch, so that `supabase/tests/verify.mjs` can execute them against real
-- PostgreSQL (via PGlite) and observe real RLS behaviour without Docker.
--
-- Where a definition mirrors Supabase's own, it is written to match the
-- observable contract (column names, return types, semantics) rather than
-- their exact internals — the tests assert behaviour, not implementation.
-- ============================================================================

-- ─────────────────────────────────────────────────────────────────────────
-- Roles
-- ─────────────────────────────────────────────────────────────────────────
--
-- PostgREST executes every request as one of these, switching with SET ROLE
-- based on the JWT. Reproducing them is what makes the RLS tests meaningful:
-- a superuser bypasses RLS entirely (even with FORCE), so every policy test
-- must run as `authenticated` or `anon` to prove anything at all.
create role anon nologin;
create role authenticated nologin;
-- BYPASSRLS is the attribute that lets the service-role client maintain
-- privileged columns. Without it here, the "service_role can write usage
-- counters" tests would fail for the wrong reason.
create role service_role nologin bypassrls;

grant usage on schema public to anon, authenticated, service_role;

/**
 * Table privileges for service_role.
 *
 * A real Supabase project grants service_role full access to the public
 * schema during project bootstrap, which is why the migrations only ever say
 * `revoke all ... from anon, authenticated` and never mention service_role —
 * it already has what it needs, and the revoke does not touch it.
 *
 * Reproducing that here matters: BYPASSRLS lets service_role ignore *policies*
 * but not table-level GRANTs, so without this the privileged paths
 * (increment_usage writing counters, the purge path hard-deleting practicals)
 * would fail with "permission denied" for a reason that does not exist in
 * production, and the harness would report a false failure.
 *
 * DEFAULT PRIVILEGES rather than a one-off GRANT, because the tables do not
 * exist yet — the migrations create them after this file runs.
 */
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;

-- Managed Supabase installs this event trigger helper before app migrations.
-- The replay only needs the object for LabDraft's execute-grant migration.
create function public.rls_auto_enable()
returns event_trigger
language plpgsql
as $$ begin null; end; $$;

-- ─────────────────────────────────────────────────────────────────────────
-- auth schema
-- ─────────────────────────────────────────────────────────────────────────
create schema if not exists auth;
grant usage on schema auth to anon, authenticated, service_role;

-- Only the columns the migrations actually read. raw_user_meta_data is
-- client-supplied at signup (which is why handle_new_user must never trust it
-- for role); raw_app_meta_data is auth-server controlled.
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb default '{}'::jsonb,
  raw_app_meta_data jsonb default '{}'::jsonb,
  email_confirmed_at timestamptz,
  created_at timestamptz not null default now()
);

/**
 * The request JWT, as PostgREST exposes it.
 *
 * Tests set this with set_config('request.jwt.claims', ...) to impersonate a
 * user, which is exactly how PostgREST populates it in production.
 */
create or replace function auth.jwt()
returns jsonb
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb,
    '{}'::jsonb
  );
$$;

/** Current user id, from the `sub` claim. NULL when unauthenticated. */
create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(auth.jwt() ->> 'sub', '')::uuid;
$$;

/** Current role claim. */
create or replace function auth.role()
returns text
language sql
stable
as $$
  select coalesce(auth.jwt() ->> 'role', '');
$$;

grant execute on function auth.jwt(), auth.uid(), auth.role()
  to anon, authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────────────
-- storage schema
-- ─────────────────────────────────────────────────────────────────────────
create schema if not exists storage;
grant usage on schema storage to anon, authenticated, service_role;

create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[],
  created_at timestamptz not null default now()
);

create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text not null,
  owner uuid,
  created_at timestamptz not null default now(),
  metadata jsonb default '{}'::jsonb
);

-- Supabase ships storage.objects with RLS already enabled; migration 008 adds
-- policies on the assumption that it is. Enabling it here reproduces that.
alter table storage.objects enable row level security;

grant select, insert, update, delete on storage.objects to authenticated, service_role;
grant select on storage.buckets to authenticated, service_role;

/**
 * Folder segments of an object path, excluding the filename.
 *
 * 'abc-uuid/avatar.png' -> {abc-uuid}
 *
 * Migration 008's policies index element [1] of this to confine each user to
 * their own prefix, so the semantics here have to match Supabase's exactly or
 * the storage isolation tests would prove nothing.
 */
create or replace function storage.foldername(name text)
returns text[]
language plpgsql
immutable
as $$
declare
  parts text[];
begin
  parts := string_to_array(name, '/');
  return parts[1:array_length(parts, 1) - 1];
end;
$$;

grant execute on function storage.foldername(text) to anon, authenticated, service_role;
