-- Keep SECURITY DEFINER trigger helpers out of the public RPC surface.
-- Trigger/event-trigger execution does not require anon/authenticated EXECUTE.

revoke execute on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.handle_new_user() to postgres, service_role;

-- The managed platform supplies this helper, but a fresh local stack may omit it.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
    grant execute on function public.rls_auto_enable() to postgres, service_role;
  end if;
end;
$$;
