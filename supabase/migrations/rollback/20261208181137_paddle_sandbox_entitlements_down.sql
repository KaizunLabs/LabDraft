drop function if exists public.sync_paddle_sandbox_subscription(
  uuid, text, public.subscription_status, text, text, text, timestamptz, timestamptz, timestamptz, timestamptz
);
alter table public.subscriptions drop column if exists provider_event_id, drop column if exists provider_event_at;
