-- Admit a completed generation and persist its usage in the same statement.
-- Account identity and the tier's limit come from the application server.
-- As with increment_usage, only service_role can call this function. Its
-- owner writes the row without relying on implicit table grants.
create function public.consume_generation_usage(
  p_user_id uuid, p_code_studio boolean, p_limit integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_code_studio is null or p_limit <= 0 then
    raise exception 'invalid generation allowance' using errcode = 'check_violation';
  end if;

  insert into public.usage_counters as u (user_id, usage_date, generations, code_studio_runs)
  values (
    p_user_id, (now() at time zone 'utc')::date,
    case when p_code_studio then 0 else 1 end,
    case when p_code_studio then 1 else 0 end
  )
  on conflict (user_id, usage_date) do update
  set generations = u.generations + excluded.generations,
      code_studio_runs = u.code_studio_runs + excluded.code_studio_runs
  where p_limit is null
     or (case when p_code_studio then u.code_studio_runs else u.generations end) < p_limit;

  return found;
end;
$$;

revoke all on function public.consume_generation_usage(uuid, boolean, integer) from public, anon, authenticated;
grant execute on function public.consume_generation_usage(uuid, boolean, integer) to service_role;
