-- ============================================================================
-- 004 — usage_counters
-- ============================================================================
--
-- Quota state. This is the table that decides what a user is allowed to do,
-- which makes it the single most security-sensitive table in the schema
-- after profiles.role.
--
-- The entire design follows from one rule (requirement 4): **the client may
-- read its own counters and may never write them.** If a user can write this
-- table, every tier limit becomes advisory — "unlimited generations" is one
-- UPDATE away. So there is no INSERT, UPDATE or DELETE policy for
-- `authenticated` at all, and the corresponding privileges are revoked.
-- Writes happen exclusively through the service-role client
-- (lib/supabase/admin.ts), which bypasses RLS.
--
-- Why a dedicated table rather than a column on profiles: profiles must be
-- user-updatable for display-name changes, and column-level grants there are
-- one careless future migration away from being widened. A separate table
-- with zero write grants cannot be widened by accident.
--
-- Why one row per (user, day) rather than a running counter with a reset
-- job: a running counter needs something to reset it, and a missed reset
-- silently locks every user out. A dated row needs no reset at all — a new
-- day is simply a new row, and yesterday's row becomes history that is
-- useful for support and abuse investigation.
-- ============================================================================

create table public.usage_counters (
  user_id uuid not null references public.profiles (id) on delete cascade,

  -- UTC day. Matches lib/rate-limit-store.ts's existing daily budget, which
  -- already buckets on the UTC date, so server-side accounting agrees across
  -- both systems rather than disagreeing near midnight.
  usage_date date not null default (now() at time zone 'utc')::date,

  generations integer not null default 0,
  code_studio_runs integer not null default 0,
  exports_pdf integer not null default 0,
  exports_docx integer not null default 0,
  saves integer not null default 0,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Composite PK gives the uniqueness constraint and the lookup index in one
  -- object. Ordered (user_id, usage_date) because every read is "this user,
  -- this day" or "this user, recent days" — both of which this prefix serves.
  primary key (user_id, usage_date),

  -- Counters are monotonic within a day; a negative value means a bug in the
  -- increment path and should fail loudly rather than silently grant quota.
  constraint usage_counters_non_negative check (
    generations >= 0
    and code_studio_runs >= 0
    and exports_pdf >= 0
    and exports_docx >= 0
    and saves >= 0
  )
);

comment on table public.usage_counters is
  'Per-user, per-UTC-day quota counters. Readable by the owning user; '
  'writable ONLY by service-role code. No client write policy exists by design.';

comment on column public.usage_counters.usage_date is
  'UTC date bucket. Matches the UTC bucketing already used by '
  'lib/rate-limit-store.ts so both accounting systems agree at midnight.';

-- ─────────────────────────────────────────────────────────────────────────
-- Indexes
-- ─────────────────────────────────────────────────────────────────────────
--
-- The composite primary key already covers every read path the application
-- has. This one index exists purely for retention: pruning old rows is a
-- range scan on usage_date with no user_id predicate, which the PK's
-- (user_id, usage_date) ordering cannot serve.
create index usage_counters_usage_date_idx on public.usage_counters (usage_date);

-- ─────────────────────────────────────────────────────────────────────────
-- Row Level Security — read-only for users, full stop
-- ─────────────────────────────────────────────────────────────────────────
alter table public.usage_counters enable row level security;
alter table public.usage_counters force row level security;

-- The ONLY policy on this table. A user may see their own usage, so the UI
-- can show "7 of 15 generations used today" without a privileged round trip.
create policy "usage_counters_select_own"
  on public.usage_counters for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "usage_counters_select_admin"
  on public.usage_counters for select
  to authenticated
  using (public.is_admin());

-- Deliberately absent: INSERT, UPDATE and DELETE policies. Under
-- deny-by-default their absence IS the enforcement. The REVOKE below is the
-- second, independent lock — so that adding a permissive policy in a future
-- migration is still not sufficient on its own to let a client write here.
revoke all on public.usage_counters from anon, authenticated;
grant select on public.usage_counters to authenticated;

create trigger usage_counters_set_updated_at
  before update on public.usage_counters
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────────────────
-- Atomic increment helper
-- ─────────────────────────────────────────────────────────────────────────
--
-- Callable only by service_role (execute is revoked from everyone else).
--
-- Exists so quota accounting is a single atomic statement. A read-then-write
-- from application code races under concurrency — the exact condition a user
-- hits when firing a 20-practical bulk job, and the exact condition an abuser
-- creates deliberately — and loses increments, handing out free quota. The
-- INSERT ... ON CONFLICT DO UPDATE form both creates the day's row and
-- increments it without a prior SELECT.
create or replace function public.increment_usage(
  p_user_id uuid,
  p_generations integer default 0,
  p_code_studio_runs integer default 0,
  p_exports_pdf integer default 0,
  p_exports_docx integer default 0,
  p_saves integer default 0
)
returns public.usage_counters
language plpgsql
security definer
set search_path = ''
as $$
declare
  result public.usage_counters;
begin
  -- Refuse to decrement. Without this, a bug (or a hostile caller that
  -- somehow reaches this function) could restore quota by passing negatives.
  if p_generations < 0 or p_code_studio_runs < 0 or p_exports_pdf < 0
     or p_exports_docx < 0 or p_saves < 0 then
    raise exception 'increment_usage does not accept negative values'
      using errcode = 'check_violation';
  end if;

  insert into public.usage_counters as u (
    user_id, usage_date, generations, code_studio_runs,
    exports_pdf, exports_docx, saves
  )
  values (
    p_user_id, (now() at time zone 'utc')::date, p_generations,
    p_code_studio_runs, p_exports_pdf, p_exports_docx, p_saves
  )
  on conflict (user_id, usage_date) do update set
    generations      = u.generations + excluded.generations,
    code_studio_runs = u.code_studio_runs + excluded.code_studio_runs,
    exports_pdf      = u.exports_pdf + excluded.exports_pdf,
    exports_docx     = u.exports_docx + excluded.exports_docx,
    saves            = u.saves + excluded.saves,
    updated_at       = now()
  returning * into result;

  return result;
end;
$$;

comment on function public.increment_usage is
  'Atomically creates-or-increments today''s counter row. service_role only. '
  'Rejects negative deltas so quota can never be restored through this path.';

-- SECURITY DEFINER functions are executable by PUBLIC unless revoked — this
-- is the single most common way a definer function becomes a privilege
-- escalation hole, so the revoke is not optional.
revoke all on function public.increment_usage(uuid, integer, integer, integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.increment_usage(uuid, integer, integer, integer, integer, integer)
  to service_role;
