alter table public.subscriptions
  add column provider_event_at timestamptz,
  add column provider_event_id text;

grant insert, update on public.subscriptions to service_role;

create function public.sync_paddle_sandbox_subscription(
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
    raise exception 'invalid Paddle sandbox subscription event' using errcode = 'check_violation';
  end if;

  -- Use the same lock as PDF issuance so entitlement changes take effect between downloads.
  perform pg_advisory_xact_lock(hashtextextended('user:' || p_user_id::text, 196));
  select s.user_id, s.provider_event_at into previous_owner, previous_event_at
  from public.subscriptions s
  where s.provider = 'paddle_sandbox' and s.external_subscription_id = p_subscription_id;
  if previous_owner is not null and previous_owner <> p_user_id then return 'conflict'; end if;
  if previous_event_at >= p_event_at then return 'ignored'; end if;

  if p_status in ('active', 'trialing') then
    update public.subscriptions s set status = 'expired'
    where s.user_id = p_user_id and s.provider = 'paddle_sandbox'
      and s.external_subscription_id <> p_subscription_id and s.status in ('active', 'trialing')
      and s.current_period_end <= now();
    if exists (
      select 1 from public.subscriptions s
      where s.user_id = p_user_id and s.status in ('active', 'trialing')
        and (s.provider <> 'paddle_sandbox' or s.external_subscription_id is distinct from p_subscription_id)
    ) then return 'conflict'; end if;
  end if;

  insert into public.subscriptions as s (
    user_id, provider, plan, status, external_subscription_id, external_customer_id,
    current_period_start, current_period_end, cancel_at, provider_event_at, provider_event_id
  ) values (
    p_user_id, 'paddle_sandbox', p_plan, p_status, p_subscription_id, p_customer_id,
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

revoke all on function public.sync_paddle_sandbox_subscription(
  uuid, text, public.subscription_status, text, text, text, timestamptz, timestamptz, timestamptz, timestamptz
) from public, anon, authenticated;
grant execute on function public.sync_paddle_sandbox_subscription(
  uuid, text, public.subscription_status, text, text, text, timestamptz, timestamptz, timestamptz, timestamptz
) to service_role;
