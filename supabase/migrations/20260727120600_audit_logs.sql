-- ============================================================================
-- 007 — audit_logs (append-only)
-- ============================================================================
--
-- The security record: who did what, when, from where.
--
-- "Append-only" (requirement 6) is enforced structurally, not by convention.
-- An audit log that the application can edit is not evidence — the first
-- thing any attacker with application-level access does is tidy up after
-- themselves. So:
--
--   * no UPDATE is possible for anyone, including service_role and the table
--     owner, via an unconditional trigger;
--   * no DELETE is possible except for the `postgres` role, which is what
--     migrations and scheduled retention jobs run as — application code
--     never holds it;
--   * clients cannot INSERT either. Entries come from server-side code
--     running as service_role, so a user cannot forge their own audit trail.
--
-- Retention: rows are kept indefinitely by this migration. A pruning job is
-- deliberately left out — deciding how long security evidence is kept is a
-- policy question, and silently discarding it after N days by default is the
-- wrong answer to make on someone's behalf. See docs/DATABASE.md.
-- ============================================================================

create table public.audit_logs (
  id bigint generated always as identity primary key,

  -- Nullable, and SET NULL rather than CASCADE on account deletion: the
  -- record of what an account did must outlive the account. CASCADE here
  -- would mean deleting a user erases the evidence of their actions, which
  -- makes the log useless for exactly the cases it exists for.
  --
  -- Also null for events that have no authenticated user yet — a failed
  -- login is the obvious one.
  user_id uuid references public.profiles (id) on delete set null,

  event public.audit_event not null,

  -- Snapshot of the actor's email at the time of the event. Denormalised on
  -- purpose: it survives both account deletion (where user_id becomes null)
  -- and email changes, so the trail stays readable. Also carries the
  -- attempted address on a failed login, where no account may exist at all.
  actor_email text,

  -- inet, not text: gives correct comparison and subnet operators for abuse
  -- investigation, and rejects malformed values at write time.
  ip_address inet,
  user_agent text,

  -- What the event was about — a saved_practicals id, the old and new role
  -- on a role change, a subscription id. Not a foreign key: the target may
  -- be hard-deleted later, and a dangling FK would either block that
  -- deletion or cascade away the log entry.
  target_id text,

  -- Event-specific detail. Must never contain credentials, tokens or
  -- generated content; see the application-side writer for what is allowed.
  metadata jsonb not null default '{}'::jsonb,

  created_at timestamptz not null default now(),

  constraint audit_logs_metadata_is_object
    check (jsonb_typeof(metadata) = 'object'),
  constraint audit_logs_metadata_size
    check (pg_column_size(metadata) < 8192)
);

comment on table public.audit_logs is
  'Append-only security log. No UPDATE for anyone; DELETE only as postgres '
  '(migrations / retention jobs). Written by service-role code only.';

comment on column public.audit_logs.user_id is
  'SET NULL on account deletion — the record must outlive the account.';
comment on column public.audit_logs.actor_email is
  'Email snapshot at event time. Survives deletion and email changes; also '
  'holds the attempted address for login_failed, where no account may exist.';
comment on column public.audit_logs.target_id is
  'Subject of the event (practical id, subscription id, ...). Intentionally '
  'not a foreign key so hard deletion of the target cannot remove the log.';

-- ─────────────────────────────────────────────────────────────────────────
-- Indexes
-- ─────────────────────────────────────────────────────────────────────────

-- "Show me this user's activity, newest first" — the account-history read,
-- and the first query asked during an investigation.
create index audit_logs_user_recent_idx
  on public.audit_logs (user_id, created_at desc);

-- "Show me all failed logins in the last hour" — event-type sweeps for abuse
-- detection, which have no user_id predicate and so cannot use the index
-- above.
create index audit_logs_event_recent_idx
  on public.audit_logs (event, created_at desc);

-- Retention and time-range exports scan purely by time.
create index audit_logs_created_at_idx
  on public.audit_logs (created_at);

-- Correlating activity from one address across accounts — the query that
-- catches one person farming many free accounts. Partial, since most rows in
-- a healthy system are ordinary authenticated actions and null IPs are
-- useless here.
create index audit_logs_ip_idx
  on public.audit_logs (ip_address, created_at desc)
  where ip_address is not null;

-- ─────────────────────────────────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────────────────────────────────
alter table public.audit_logs enable row level security;
alter table public.audit_logs force row level security;

-- Users may read their own trail. This is a transparency feature ("recent
-- account activity") and also the honest answer to a data-access request.
create policy "audit_logs_select_own"
  on public.audit_logs for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "audit_logs_select_admin"
  on public.audit_logs for select
  to authenticated
  using (public.is_admin());

-- No INSERT policy: a client that can write here can fabricate its own
-- history, which is strictly worse than having no log.
-- No UPDATE or DELETE policy: append-only.
revoke all on public.audit_logs from anon, authenticated;
grant select on public.audit_logs to authenticated;

-- ─────────────────────────────────────────────────────────────────────────
-- Append-only enforcement
-- ─────────────────────────────────────────────────────────────────────────
--
-- The policies above already deny UPDATE and DELETE to `authenticated`. This
-- trigger is what extends the guarantee to service_role and to the table
-- owner — the two identities that bypass RLS, and therefore the two that
-- could otherwise rewrite history. Without it, "append-only" would mean
-- "append-only for people who were not going to tamper with it anyway".
create or replace function public.audit_logs_reject_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'audit_logs is append-only: UPDATE is not permitted'
      using errcode = 'insufficient_privilege';
  end if;

  -- Retention and legal erasure still need a way out, but it must not be
  -- reachable from application code. `postgres` is the migration/maintenance
  -- identity; service_role (what the app uses) is not it.
  if tg_op = 'DELETE' and current_user <> 'postgres' then
    raise exception 'audit_logs is append-only: DELETE requires the postgres role'
      using errcode = 'insufficient_privilege';
  end if;

  return null;
end;
$$;

create trigger audit_logs_no_update
  before update on public.audit_logs
  for each row execute function public.audit_logs_reject_mutation();

create trigger audit_logs_no_delete
  before delete on public.audit_logs
  for each row execute function public.audit_logs_reject_mutation();

-- ─────────────────────────────────────────────────────────────────────────
-- Write helper
-- ─────────────────────────────────────────────────────────────────────────
--
-- service_role only. Exists so the application has one narrow, reviewable
-- entry point for writing audit entries, rather than scattered INSERTs whose
-- column sets drift.
create or replace function public.record_audit_event(
  p_event public.audit_event,
  p_user_id uuid default null,
  p_actor_email text default null,
  p_ip_address inet default null,
  p_user_agent text default null,
  p_target_id text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id bigint;
begin
  insert into public.audit_logs (
    event, user_id, actor_email, ip_address, user_agent, target_id, metadata
  )
  values (
    p_event, p_user_id, p_actor_email, p_ip_address, p_user_agent, p_target_id,
    coalesce(p_metadata, '{}'::jsonb)
  )
  returning id into new_id;

  return new_id;
end;
$$;

comment on function public.record_audit_event is
  'Single write path for audit entries. service_role only.';

-- As with increment_usage: a SECURITY DEFINER function is executable by
-- PUBLIC unless revoked, and leaving it so would let any authenticated user
-- forge audit entries.
revoke all on function public.record_audit_event(
  public.audit_event, uuid, text, inet, text, text, jsonb
) from public, anon, authenticated;
grant execute on function public.record_audit_event(
  public.audit_event, uuid, text, inet, text, text, jsonb
) to service_role;
