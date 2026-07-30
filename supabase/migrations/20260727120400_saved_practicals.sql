-- ============================================================================
-- 005 — saved_practicals
-- ============================================================================
--
-- The user's library: saved generations, history and favorites.
--
-- Shape is driven by requirement 5 — one table serving Programming Lab,
-- General Practical and future lab types, rather than a table per generator.
-- The alternative (saved_programming_practicals, saved_general_practicals,
-- ...) forces every listing query into a UNION that grows with the product,
-- and duplicates the RLS policies once per table, which is exactly how one
-- of them eventually ends up with a subtly different policy.
--
-- The columns common to every lab type are real columns (indexable, typed,
-- constrainable); everything generator-specific lives in `metadata` and
-- `generated_result`. Adding a lab type therefore needs one enum value and
-- no migration to this table.
-- ============================================================================

create table public.saved_practicals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,

  lab_type public.lab_type not null,

  -- ── Common, queryable fields ────────────────────────────────────────────
  title text not null,
  subject text,
  -- Language for programming labs; the technology stack string for Code
  -- Studio (joined with STACK_SEPARATOR, see lib/technologies.ts); null for
  -- general practicals.
  language text,
  -- The user's own input (aim / prompt / instructions) — kept so a saved
  -- practical can be regenerated or edited later, not just re-read.
  prompt text,

  -- ── Payload ─────────────────────────────────────────────────────────────
  -- The generator's parsed output, exactly as the app's result state holds
  -- it. jsonb rather than a normalised set of section tables because the
  -- section list is defined in lib/ai-types.ts and changes with the product;
  -- normalising it would mean a migration every time a section is added, for
  -- data that is only ever read back whole.
  generated_result jsonb not null,

  -- Generator-specific extras: environment, section selection, provider,
  -- practical number, figure specs. Anything that is not common to all lab
  -- types belongs here rather than as a mostly-null column.
  metadata jsonb not null default '{}'::jsonb,

  is_favorite boolean not null default false,

  -- Soft delete. Present so "delete practical" is recoverable within a
  -- retention window and so the corresponding audit_logs entry still has a
  -- row to point at. Hard deletion remains available to the user via a
  -- purge path in a later phase.
  deleted_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint saved_practicals_title_not_blank
    check (length(btrim(title)) > 0),
  constraint saved_practicals_title_length
    check (length(title) <= 300),
  constraint saved_practicals_generated_result_is_object
    check (jsonb_typeof(generated_result) = 'object'),
  constraint saved_practicals_metadata_is_object
    check (jsonb_typeof(metadata) = 'object'),
  -- Caps a single saved practical at ~1 MB. Generated practicals are a few
  -- KB; this exists so the library cannot be used as free bulk storage.
  constraint saved_practicals_result_size
    check (pg_column_size(generated_result) < 1048576),
  constraint saved_practicals_metadata_size
    check (pg_column_size(metadata) < 65536)
);

comment on table public.saved_practicals is
  'User library across all lab types. Common fields are columns; '
  'generator-specific data lives in metadata/generated_result so a new lab '
  'type needs an enum value, not a migration.';

comment on column public.saved_practicals.lab_type is
  'Which generator produced this. Extend public.lab_type to add more.';
comment on column public.saved_practicals.generated_result is
  'Parsed generator output as held in the app''s result state. Size-capped.';
comment on column public.saved_practicals.metadata is
  'Generator-specific extras (environment, sections, provider, figures).';
comment on column public.saved_practicals.deleted_at is
  'Soft delete. Non-null rows are hidden from the library but still '
  'referenced by their audit_logs entry.';

-- ─────────────────────────────────────────────────────────────────────────
-- Indexes
-- ─────────────────────────────────────────────────────────────────────────

-- The library listing: "my practicals, newest first, excluding deleted".
-- Composite and partial together — user_id leads because every query filters
-- on it, created_at DESC matches the sort so the planner can walk the index
-- instead of sorting, and the partial WHERE keeps soft-deleted rows out of
-- the index entirely rather than filtering them after the fact.
create index saved_practicals_user_recent_idx
  on public.saved_practicals (user_id, created_at desc)
  where deleted_at is null;

-- The favorites view. Partial on both conditions, so this index contains
-- only rows that the favorites screen can actually display — typically a
-- tiny fraction of the table.
create index saved_practicals_user_favorites_idx
  on public.saved_practicals (user_id, created_at desc)
  where is_favorite and deleted_at is null;

-- Filtering the library by lab type ("show only Code Studio").
create index saved_practicals_user_lab_type_idx
  on public.saved_practicals (user_id, lab_type, created_at desc)
  where deleted_at is null;

-- Retention sweeps for soft-deleted rows. Partial, so it indexes only the
-- rows a purge job is looking for.
create index saved_practicals_deleted_at_idx
  on public.saved_practicals (deleted_at)
  where deleted_at is not null;

-- ─────────────────────────────────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────────────────────────────────
alter table public.saved_practicals enable row level security;
alter table public.saved_practicals force row level security;

create policy "saved_practicals_select_own"
  on public.saved_practicals for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- WITH CHECK pins ownership at insert time. Without it a client could POST
-- a row with someone else's user_id and plant content in their library —
-- the row would not be visible to the attacker afterwards, which makes this
-- exactly the kind of bug that is never noticed until it is abused.
create policy "saved_practicals_insert_own"
  on public.saved_practicals for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

-- USING controls which rows may be updated; WITH CHECK controls what they
-- may become. Both are required — with only USING, a user could update their
-- own row and reassign user_id to another account.
create policy "saved_practicals_update_own"
  on public.saved_practicals for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Hard delete stays available to the owner. The application performs soft
-- deletes (setting deleted_at) for the recoverable path; this policy backs
-- the eventual "delete permanently" action so a user can genuinely remove
-- their own data.
create policy "saved_practicals_delete_own"
  on public.saved_practicals for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- No admin SELECT policy. Saved practicals are the user's own coursework,
-- and there is no support workflow that needs to read their contents; admin
-- access, if it is ever required, should be a deliberate service-role action
-- that leaves an audit_logs entry rather than an ambient RLS grant.
revoke all on public.saved_practicals from anon, authenticated;
grant select, insert, update, delete on public.saved_practicals to authenticated;

create trigger saved_practicals_set_updated_at
  before update on public.saved_practicals
  for each row execute function public.set_updated_at();
