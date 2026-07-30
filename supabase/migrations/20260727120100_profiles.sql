-- ============================================================================
-- 002 — profiles
-- ============================================================================
--
-- One row per authenticated user, created automatically on signup. This is
-- the identity table the rest of the schema hangs off.
--
-- Explicitly NOT here: usage counters, quota state and subscription state.
-- They live in dedicated tables (004, 006) because they are written by
-- different actors on a different cadence — a user may update their display
-- name freely, but must never touch a counter that decides what they are
-- allowed to do. Keeping them in separate tables makes that boundary
-- enforceable with table-level grants rather than hoping every future policy
-- remembers to exclude a column.
-- ============================================================================

create table public.profiles (
  -- Shares the primary key with auth.users. CASCADE so deleting an account
  -- removes the profile; the audit trail deliberately survives (see 007).
  id uuid primary key references auth.users (id) on delete cascade,

  -- Denormalised from auth.users for querying and display. Kept in sync by
  -- the signup trigger below; auth.users remains the source of truth.
  email text,

  full_name text,

  -- Storage object path (e.g. 'avatars/<user-id>/avatar.webp'), NOT a public
  -- URL. Buckets are private (see 008), so the application mints a short-
  -- lived signed URL at render time. Storing a path rather than a URL means
  -- rotating bucket configuration does not invalidate every row.
  avatar_url text,

  -- Which identity provider was used: 'google', 'github', 'email'.
  provider text,

  -- Authorization tier. Client UPDATE on this column is revoked below; only
  -- service-role code may change it.
  role public.user_role not null default 'student',

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_login timestamptz,

  -- Guards against a malformed provider string reaching display code.
  constraint profiles_provider_check
    check (provider is null or provider = lower(provider))
);

comment on table public.profiles is
  'One row per authenticated user, created by the on-signup trigger. Holds '
  'identity and display data only — never quota, usage or billing state.';

comment on column public.profiles.id is
  'Primary key, shared with auth.users.id. CASCADE on account deletion.';
comment on column public.profiles.email is
  'Denormalised from auth.users for display/querying. auth.users is authoritative.';
comment on column public.profiles.avatar_url is
  'Supabase Storage object PATH, not a URL. Buckets are private; the app '
  'signs a short-lived URL on demand.';
comment on column public.profiles.provider is
  'Identity provider used at signup: google | github | email.';
comment on column public.profiles.role is
  'Access tier. Service-role writes only — client UPDATE is revoked at the '
  'column level, and a trigger rejects any change that slips past.';
comment on column public.profiles.last_login is
  'Stamped by service-role code on each successful sign-in.';

-- ─────────────────────────────────────────────────────────────────────────
-- Indexes
-- ─────────────────────────────────────────────────────────────────────────

-- Case-insensitive lookup by email (support, deduplication, admin search).
-- Not UNIQUE: auth.users already enforces email uniqueness, and duplicating
-- that constraint here would make the signup trigger fail on legitimate
-- provider-linking flows rather than degrade gracefully.
create index profiles_email_lower_idx on public.profiles (lower(email));

-- Admin dashboards filter by tier ("how many premium users?"). Partial,
-- because 'student' is the overwhelming majority and indexing it would cost
-- write throughput for a scan the planner would reject anyway.
create index profiles_role_idx on public.profiles (role)
  where role <> 'student';

-- ─────────────────────────────────────────────────────────────────────────
-- Row Level Security — deny by default
-- ─────────────────────────────────────────────────────────────────────────
--
-- ENABLE with no policy = deny all. Each policy below re-opens exactly one
-- operation for exactly one subject. FORCE additionally subjects the table
-- OWNER to these policies, closing the hole where code running as the owner
-- (a migration, a SECURITY DEFINER function) silently bypasses them.
-- service_role holds the BYPASSRLS attribute and is unaffected by FORCE,
-- which is what lets the admin client maintain privileged columns.
alter table public.profiles enable row level security;
alter table public.profiles force row level security;

-- Read own profile. `(select auth.uid())` rather than a bare `auth.uid()`:
-- the subquery form is evaluated once per statement as an InitPlan instead of
-- once per row, which is a large difference on any scan.
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

-- Admins may read every profile (support and moderation).
create policy "profiles_select_admin"
  on public.profiles for select
  to authenticated
  using (public.is_admin());

-- Update own profile. The WITH CHECK repeats the USING expression so a user
-- cannot re-key their row onto another user's id — USING decides which rows
-- are visible to the UPDATE, WITH CHECK decides what the result may look
-- like, and omitting the latter is a classic RLS mistake.
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- No INSERT policy: rows are created exclusively by the signup trigger.
-- No DELETE policy: profiles die with the auth.users row via CASCADE.
-- Both omissions are the deny-by-default posture doing its job.

-- ─────────────────────────────────────────────────────────────────────────
-- Column-level privileges — the real defence for privileged columns
-- ─────────────────────────────────────────────────────────────────────────
--
-- RLS decides WHICH ROWS a statement may touch; it cannot express WHICH
-- COLUMNS. Without this, "profiles_update_own" would happily allow
--     update profiles set role = 'admin' where id = auth.uid();
-- because the row genuinely is the user's own. Column-level GRANT is the
-- mechanism that closes it, and Postgres enforces it before any policy runs.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;

-- ─────────────────────────────────────────────────────────────────────────
-- Trigger guard — belt and braces over the column grants
-- ─────────────────────────────────────────────────────────────────────────
--
-- Redundant with the GRANT above by design. A future migration that widens
-- the grant (or a superuser session) would otherwise silently re-open
-- privilege escalation; this makes the attempt fail loudly instead. Raising
-- beats silently restoring the old value, because a silent restore looks
-- like a bug to the caller and hides the attempt from the logs.
create or replace function public.profiles_guard_privileged_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- service_role legitimately maintains these columns.
  if public.jwt_role() = 'service_role' then
    return new;
  end if;

  if new.role is distinct from old.role then
    raise exception 'profiles.role may only be changed by service-role code'
      using errcode = 'insufficient_privilege';
  end if;

  if new.id is distinct from old.id then
    raise exception 'profiles.id is immutable'
      using errcode = 'insufficient_privilege';
  end if;

  if new.created_at is distinct from old.created_at then
    raise exception 'profiles.created_at is immutable'
      using errcode = 'insufficient_privilege';
  end if;

  return new;
end;
$$;

create trigger profiles_guard_privileged_columns
  before update on public.profiles
  for each row execute function public.profiles_guard_privileged_columns();

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- The signup trigger that populates this table lives in migration 003, not
-- here. It also inserts a user_settings row, and defining it before that
-- table exists would leave a window where a signup between the two
-- migrations fails at runtime. Creating it last removes the hazard entirely.
