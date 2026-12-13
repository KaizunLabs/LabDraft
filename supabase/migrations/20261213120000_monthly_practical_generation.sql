create or replace function public.consume_monthly_practical_generation(p_user_id uuid, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  utc_day date := (now() at time zone 'utc')::date;
  month_start date := date_trunc('month', utc_day::timestamp)::date;
  month_end date := (month_start + interval '1 month')::date;
begin
  if p_user_id is null or p_limit <= 0 then
    raise exception 'invalid generation allowance' using errcode = 'check_violation';
  end if;

  -- The month's usage spans several daily ledger rows. Serialize count and
  -- increment for each account across app instances before examining the cap.
  perform pg_advisory_xact_lock(hashtextextended('labdraft:practical:' || p_user_id::text, 0));
  if p_limit is not null and (
    select coalesce(sum(u.generations), 0)
    from public.usage_counters u
    where u.user_id = p_user_id and u.usage_date >= month_start and u.usage_date < month_end
  ) >= p_limit then
    return false;
  end if;

  insert into public.usage_counters as u (user_id, usage_date, generations)
  values (p_user_id, utc_day, 1)
  on conflict (user_id, usage_date) do update
  set generations = u.generations + 1;
  return true;
end;
$$;

revoke all on function public.consume_monthly_practical_generation(uuid, integer) from public, anon, authenticated;
grant execute on function public.consume_monthly_practical_generation(uuid, integer) to service_role;
