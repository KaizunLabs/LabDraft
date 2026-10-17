-- Keep SECURITY DEFINER trigger helpers out of the public RPC surface.
-- Trigger/event-trigger execution does not require anon/authenticated EXECUTE.

revoke execute on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.handle_new_user() to postgres, service_role;

revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
grant execute on function public.rls_auto_enable() to postgres, service_role;
