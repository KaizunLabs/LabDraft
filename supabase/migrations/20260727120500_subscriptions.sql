-- ============================================================================
-- 006 — subscriptions
-- ============================================================================
--
-- Billing state. Created now, ahead of any payment integration, because
-- retrofitting it later would mean migrating live premium users — and
-- because profiles.role already has a 'premium' value that needs somewhere
-- authoritative to be derived from.
--
-- Relationship to profiles.role: this table is the source of truth for
-- *why* someone is premium; profiles.role is the cached answer the rest of
-- the app reads. Service-role code updates role when a subscription changes
-- state. Keeping them separate means an expired subscription leaves an
-- auditable record instead of vanishing when the role flips back.
--
-- Provider-agnostic on purpose: Stripe, Razorpay and Paddle all express the
-- same lifecycle, and the external identifiers are just text. Committing to
-- one provider's column names here would guarantee a migration later.
-- ============================================================================

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,

  status public.subscription_status not null,

  -- 'stripe' | 'razorpay' | 'paddle' | ... Free-text so adding a provider
  -- needs no migration; it is never used for an authorization decision.
  provider text not null,
  -- Plan identifier as the provider names it.
  plan text not null,

  -- Provider-side identifiers, kept for reconciliation and webhook lookup.
  external_customer_id text,
  external_subscription_id text,

  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at timestamptz,
  canceled_at timestamptz,
  trial_end timestamptz,

  metadata jsonb not null default '{}'::jsonb,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint subscriptions_metadata_is_object
    check (jsonb_typeof(metadata) = 'object'),
  constraint subscriptions_period_order
    check (
      current_period_start is null
      or current_period_end is null
      or current_period_end >= current_period_start
    )
);

comment on table public.subscriptions is
  'Billing state, provider-agnostic. Source of truth for premium entitlement; '
  'profiles.role is the cached projection of it. Service-role writes only.';

comment on column public.subscriptions.external_subscription_id is
  'Provider-side subscription id. Unique when present, so a replayed webhook '
  'updates the existing row instead of creating a duplicate entitlement.';

-- ─────────────────────────────────────────────────────────────────────────
-- Indexes
-- ─────────────────────────────────────────────────────────────────────────

-- "What is this user's subscription?" — the read the app makes on sign-in.
create index subscriptions_user_id_idx on public.subscriptions (user_id);

-- Webhook reconciliation looks a subscription up by its provider id. UNIQUE
-- rather than a plain index: it is what makes webhook handling idempotent.
-- Payment providers retry aggressively and deliver out of order, so without
-- this a retried "subscription.created" silently creates a second active
-- subscription for the same user.
create unique index subscriptions_external_id_key
  on public.subscriptions (provider, external_subscription_id)
  where external_subscription_id is not null;

-- At most one live subscription per user. Partial UNIQUE so historical
-- canceled/expired rows accumulate freely while the entitlement question
-- ("is this user premium right now?") stays unambiguous — two concurrent
-- active rows would make it answerable two different ways.
create unique index subscriptions_one_active_per_user
  on public.subscriptions (user_id)
  where status in ('active', 'trialing');

-- Expiry sweeps: find subscriptions whose period has lapsed so role can be
-- demoted. Partial, since only live rows can expire.
create index subscriptions_period_end_idx
  on public.subscriptions (current_period_end)
  where status in ('active', 'trialing', 'past_due');

-- ─────────────────────────────────────────────────────────────────────────
-- Row Level Security — read-only for users
-- ─────────────────────────────────────────────────────────────────────────
--
-- Same posture as usage_counters, for the same reason: this table decides
-- entitlement. A user who can write it can grant themselves premium. Writes
-- come only from webhook handlers running as service_role.
alter table public.subscriptions enable row level security;
alter table public.subscriptions force row level security;

-- Users may see their own billing state (plan, renewal date, cancellation).
create policy "subscriptions_select_own"
  on public.subscriptions for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "subscriptions_select_admin"
  on public.subscriptions for select
  to authenticated
  using (public.is_admin());

-- No INSERT / UPDATE / DELETE policy, and no write grants. Deliberate.
revoke all on public.subscriptions from anon, authenticated;
grant select on public.subscriptions to authenticated;

create trigger subscriptions_set_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();
