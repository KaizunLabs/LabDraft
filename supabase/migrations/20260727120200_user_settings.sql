-- ============================================================================
-- 003 — user_settings + the signup trigger
-- ============================================================================
--
-- Per-user preferences, split from profiles on purpose. Preferences are
-- written often and read rarely; identity is read constantly and written
-- almost never. Separating them keeps the hot table narrow, and means a
-- future preference column never widens a row that RLS policies and joins
-- touch on every request.
--
-- Today this is where the branding options currently kept in localStorage
-- (lib/branding.ts) will move once accounts exist, so a student's institution
-- name and logo follow them across devices instead of living in one browser.
-- ============================================================================

create table public.user_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,

  -- ── Branding (requirement 7) ────────────────────────────────────────────
  -- Mirrors the fields lib/branding.ts already manages client-side. Every
  -- generated document also carries mandatory LabDraft attribution, which is
  -- applied by the export pipeline and is deliberately NOT configurable here
  -- — see docs/DATABASE.md.
  institution_name text,
  -- Storage object path, not a URL. Same reasoning as profiles.avatar_url.
  institution_logo_path text,
  student_name text,
  roll_number text,
  enrolment_number text,
  course text,
  department text,
  semester text,

  -- ── Editor / export preferences ─────────────────────────────────────────
  -- Free-form on purpose: the set of practical sections is defined in
  -- lib/ai-types.ts and changes with the product. A jsonb column absorbs
  -- those changes without a migration, and nothing here influences
  -- authorization, so loose typing costs nothing in safety.
  default_sections jsonb not null default '[]'::jsonb,
  preferences jsonb not null default '{}'::jsonb,

  theme text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Bounds what a client can store. jsonb columns are an easy way to turn a
  -- free tier into unmetered storage, and these caps are far above any
  -- legitimate use.
  constraint user_settings_default_sections_is_array
    check (jsonb_typeof(default_sections) = 'array'),
  constraint user_settings_preferences_is_object
    check (jsonb_typeof(preferences) = 'object'),
  constraint user_settings_preferences_size
    check (pg_column_size(preferences) < 16384),
  constraint user_settings_theme_check
    check (theme is null or theme in ('light', 'dark'))
);

comment on table public.user_settings is
  'Per-user preferences and branding inputs. One row per profile, created by '
  'the signup trigger. Contains nothing that influences authorization.';

comment on column public.user_settings.institution_logo_path is
  'Supabase Storage object path for the user-uploaded institution logo.';
comment on column public.user_settings.preferences is
  'Open-ended UI preferences. Size-capped; never consulted for access control.';

-- No secondary indexes. The table is only ever read by primary key
-- (user_id), so anything else would be write cost with no read benefit.

-- ─────────────────────────────────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────────────────────────────────
alter table public.user_settings enable row level security;
alter table public.user_settings force row level security;

create policy "user_settings_select_own"
  on public.user_settings for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- INSERT is allowed (unlike profiles) so a user whose row is somehow missing
-- can self-heal. WITH CHECK pins user_id to the caller, so this cannot be
-- used to create a settings row belonging to someone else.
create policy "user_settings_insert_own"
  on public.user_settings for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "user_settings_update_own"
  on public.user_settings for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "user_settings_delete_own"
  on public.user_settings for delete
  to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.user_settings from anon, authenticated;
grant select, insert, update, delete on public.user_settings to authenticated;

create trigger user_settings_set_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────────────────
-- Signup trigger
-- ─────────────────────────────────────────────────────────────────────────
--
-- Deferred to this migration because it writes to both profiles (002) and
-- user_settings (above), so both must exist before it can run.
--
-- SECURITY DEFINER because the signing-up user has no INSERT privilege on
-- either table. `set search_path = ''` is mandatory: without it a caller who
-- controls search_path could shadow a referenced object and have it execute
-- with the definer's privileges. Every object below is schema-qualified for
-- that reason.
--
-- role is hardcoded to 'student' and is NEVER read from raw_user_meta_data.
-- That field is supplied by the client at signup, so honouring a role claim
-- there would let anyone register themselves as an admin.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url, provider, role, last_login)
  values (
    new.id,
    new.email,
    -- Providers disagree on the display-name key; fall through the common
    -- ones rather than leaving it null.
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      new.raw_user_meta_data ->> 'user_name'
    ),
    new.raw_user_meta_data ->> 'avatar_url',
    -- raw_app_meta_data is auth-server-controlled, unlike raw_user_meta_data.
    new.raw_app_meta_data ->> 'provider',
    'student',
    now()
  )
  -- Idempotent: provider linking and replayed webhooks can fire this more
  -- than once for the same id. A duplicate-key error here would abort the
  -- signup transaction itself and lock the user out of their own account.
  on conflict (id) do nothing;

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

comment on function public.handle_new_user() is
  'Creates profile + user_settings on signup. role is hardcoded to student and '
  'never read from user-supplied metadata. Idempotent via ON CONFLICT.';

-- AFTER INSERT, deliberately: a failure in here must not roll back account
-- creation in auth.users.
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
