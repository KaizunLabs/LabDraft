create table public.live_paddle_checkouts (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  plan text not null check (plan in ('plus', 'pro', 'max')),
  transaction_id text not null unique check (transaction_id ~ '^txn_[a-z0-9]{26}$')
);

alter table public.live_paddle_checkouts enable row level security;
alter table public.live_paddle_checkouts force row level security;
revoke all on public.live_paddle_checkouts from public, anon, authenticated, service_role;
grant select, insert, delete on public.live_paddle_checkouts to service_role;
