-- Live billing uses separate records and RPC entry points from Sandbox.

create function public.get_pdf_plan(p_user_id uuid, p_provider text)
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select case when p_user_id is null then 'guest' else coalesce((
    select s.plan
    from public.subscriptions s
    where s.user_id = p_user_id and s.provider = p_provider and p_provider = 'paddle_live'
      and s.status in ('active', 'trialing') and s.plan in ('plus', 'pro', 'max')
      and s.current_period_end > now() and (s.cancel_at is null or s.cancel_at > now())
    limit 1
  ), 'free') end;
$$;
revoke all on function public.get_pdf_plan(uuid, text) from public, anon, authenticated;
grant execute on function public.get_pdf_plan(uuid, text) to authenticated, service_role;

create function public.issue_pdf_download(p_user_id uuid, p_guest text, p_fingerprint text, p_provider text)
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
  if p_provider is distinct from 'paddle_live' then
    raise exception 'invalid live billing provider' using errcode = 'check_violation';
  end if;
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
  download_plan := public.get_pdf_plan(p_user_id, p_provider);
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

revoke all on function public.issue_pdf_download(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.issue_pdf_download(uuid, text, text, text) to service_role;


create function public.sync_paddle_live_subscription(
  p_user_id uuid, p_plan text, p_status public.subscription_status,
  p_subscription_id text, p_customer_id text, p_event_id text, p_event_at timestamptz,
  p_period_start timestamptz, p_period_end timestamptz, p_cancel_at timestamptz
)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  previous_owner uuid;
  previous_event_at timestamptz;
begin
  if p_user_id is null or p_plan is null or p_plan not in ('plus', 'pro', 'max')
    or p_subscription_id is null or p_subscription_id !~ '^sub_[a-z0-9]{26}$'
    or p_customer_id is null or p_customer_id !~ '^ctm_[a-z0-9]{26}$'
    or p_event_id is null or p_event_id !~ '^evt_[a-z0-9]{26}$' or p_event_at is null
    or p_status is null then
    raise exception 'invalid Paddle live subscription event' using errcode = 'check_violation';
  end if;

  -- Use the same lock as PDF issuance so entitlement changes take effect between downloads.
  perform pg_advisory_xact_lock(hashtextextended('user:' || p_user_id::text, 196));
  select s.user_id, s.provider_event_at into previous_owner, previous_event_at
  from public.subscriptions s
  where s.provider = 'paddle_live' and s.external_subscription_id = p_subscription_id;
  if previous_owner is not null and previous_owner <> p_user_id then return 'conflict'; end if;
  if previous_event_at >= p_event_at then return 'ignored'; end if;

  if p_status in ('active', 'trialing') then
    update public.subscriptions s set status = 'expired'
    where s.user_id = p_user_id and s.provider = 'paddle_live'
      and s.external_subscription_id <> p_subscription_id and s.status in ('active', 'trialing')
      and s.current_period_end <= now();
    if exists (
      select 1 from public.subscriptions s
      where s.user_id = p_user_id and s.status in ('active', 'trialing')
        and (s.provider <> 'paddle_live' or s.external_subscription_id is distinct from p_subscription_id)
    ) then return 'conflict'; end if;
  end if;

  insert into public.subscriptions as s (
    user_id, provider, plan, status, external_subscription_id, external_customer_id,
    current_period_start, current_period_end, cancel_at, provider_event_at, provider_event_id
  ) values (
    p_user_id, 'paddle_live', p_plan, p_status, p_subscription_id, p_customer_id,
    p_period_start, p_period_end, p_cancel_at, p_event_at, p_event_id
  ) on conflict (provider, external_subscription_id) where external_subscription_id is not null
  do update set plan = excluded.plan, status = excluded.status, external_customer_id = excluded.external_customer_id,
    current_period_start = excluded.current_period_start, current_period_end = excluded.current_period_end,
    cancel_at = excluded.cancel_at, provider_event_at = excluded.provider_event_at, provider_event_id = excluded.provider_event_id
  where s.user_id = excluded.user_id and (s.provider_event_at is null or s.provider_event_at < excluded.provider_event_at);

  if found then return 'applied'; end if;
  return 'ignored';
end;
$$;

revoke all on function public.sync_paddle_live_subscription(
  uuid, text, public.subscription_status, text, text, text, timestamptz, timestamptz, timestamptz, timestamptz
) from public, anon, authenticated;
grant execute on function public.sync_paddle_live_subscription(
  uuid, text, public.subscription_status, text, text, text, timestamptz, timestamptz, timestamptz, timestamptz
) to service_role;

