-- Keep document fingerprints and issuance times only. PDF contents stay out of Postgres.
create table public.pdf_downloads (
  subject text not null,
  user_id uuid references public.profiles (id) on delete cascade,
  fingerprint text not null check (fingerprint ~ '^[0-9a-f]{64}$'),
  issued_at timestamptz not null default now(),
  primary key (subject, fingerprint),
  check (case when user_id is null then subject ~ '^guest:[0-9a-f]{64}$' else subject = 'user:' || user_id::text end)
);
create index pdf_downloads_subject_issued_idx on public.pdf_downloads (subject, issued_at);
create index pdf_downloads_user_id_idx on public.pdf_downloads (user_id) where user_id is not null;
alter table public.pdf_downloads enable row level security;
alter table public.pdf_downloads force row level security;
revoke all on public.pdf_downloads from public, anon, authenticated;
grant select, insert on public.pdf_downloads to service_role;

create table public.pdf_ad_rewards (
  provider_event_id text primary key check (char_length(provider_event_id) between 1 and 255),
  user_id uuid not null references public.profiles (id) on delete cascade,
  completed_at timestamptz not null
);
create index pdf_ad_rewards_user_completed_idx on public.pdf_ad_rewards (user_id, completed_at);
alter table public.pdf_ad_rewards enable row level security;
alter table public.pdf_ad_rewards force row level security;
revoke all on public.pdf_ad_rewards from public, anon, authenticated;
grant select, insert on public.pdf_ad_rewards to service_role;

-- The invoker also needs table access on projects without default Data API grants.
grant select on public.subscriptions to service_role;

create function public.get_pdf_plan(p_user_id uuid)
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select case when p_user_id is null then 'guest' else coalesce((
    select s.plan
    from public.subscriptions s
    where s.user_id = p_user_id and s.provider = 'paddle_sandbox'
      and s.status in ('active', 'trialing') and s.plan in ('plus', 'pro', 'max')
      and s.current_period_end > now() and (s.cancel_at is null or s.cancel_at > now())
    limit 1
  ), 'free') end;
$$;
revoke all on function public.get_pdf_plan(uuid) from public, anon, authenticated;
grant execute on function public.get_pdf_plan(uuid) to authenticated, service_role;

-- Call only from a server after verifying a provider's completion and account binding.
create function public.credit_pdf_ad_reward(p_user_id uuid, p_provider_event_id text, p_completed_at timestamptz)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  week_start timestamptz := date_trunc('week', now(), 'UTC');
begin
  if p_user_id is null or p_provider_event_id is null or char_length(p_provider_event_id) not between 1 and 255
      or p_completed_at is null or p_completed_at < week_start or p_completed_at > now() then
    return false;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('user:' || p_user_id::text, 196));
  if public.get_pdf_plan(p_user_id) <> 'free' or (
    select count(*) from public.pdf_ad_rewards r
    where r.user_id = p_user_id and r.completed_at >= week_start and r.completed_at < week_start + interval '168 hours'
  ) >= 2 then
    return false;
  end if;

  insert into public.pdf_ad_rewards (provider_event_id, user_id, completed_at)
  values (p_provider_event_id, p_user_id, p_completed_at)
  on conflict (provider_event_id) do nothing;
  return found;
end;
$$;
revoke all on function public.credit_pdf_ad_reward(uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.credit_pdf_ad_reward(uuid, text, timestamptz) to service_role;

create function public.issue_pdf_download(p_user_id uuid, p_guest text, p_fingerprint text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  download_subject text;
  download_plan text;
  download_limit integer;
  download_time timestamptz;
  week_start timestamptz;
  used integer;
begin
  if p_user_id is not null and p_guest is null then
    download_subject := 'user:' || p_user_id::text;
  elsif p_user_id is null and p_guest ~ '^[0-9a-f]{64}$' then
    download_subject := 'guest:' || p_guest;
  else
    raise exception 'invalid PDF download subject' using errcode = 'check_violation';
  end if;
  if p_fingerprint is null or p_fingerprint !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid PDF fingerprint' using errcode = 'check_violation';
  end if;

  -- Serialize both repeated and distinct downloads for this subject across tabs and instances.
  perform pg_advisory_xact_lock(hashtextextended(download_subject, 196));
  week_start := date_trunc('week', now(), 'UTC');
  download_plan := public.get_pdf_plan(p_user_id);
  download_limit := case download_plan when 'plus' then 15 when 'pro' then 50 when 'max' then 120 else 3 end;
  if download_plan = 'free' then
    select download_limit + least(2, count(*)) into download_limit
    from public.pdf_ad_rewards r
    where r.user_id = p_user_id and r.completed_at >= week_start and r.completed_at < week_start + interval '168 hours';
  end if;

  select d.issued_at into download_time
  from public.pdf_downloads d where d.subject = download_subject and d.fingerprint = p_fingerprint;
  select count(*) into used
  from public.pdf_downloads d
  where d.subject = download_subject and d.issued_at >= week_start and d.issued_at < week_start + interval '168 hours';

  if download_time is not null then
    return jsonb_build_object('allowed', true, 'charged', false, 'issuedAt', download_time,
      'remaining', greatest(0, download_limit - used), 'plan', download_plan);
  end if;
  if used >= download_limit then
    return jsonb_build_object('allowed', false, 'charged', false, 'remaining', 0, 'plan', download_plan);
  end if;

  insert into public.pdf_downloads (subject, user_id, fingerprint)
  values (download_subject, p_user_id, p_fingerprint)
  returning issued_at into download_time;
  if p_user_id is not null then
    perform public.increment_usage(p_user_id, p_exports_pdf => 1);
  end if;
  return jsonb_build_object('allowed', true, 'charged', true, 'issuedAt', download_time,
    'remaining', download_limit - used - 1, 'plan', download_plan);
end;
$$;

revoke all on function public.issue_pdf_download(uuid, text, text) from public, anon, authenticated;
grant execute on function public.issue_pdf_download(uuid, text, text) to service_role;
