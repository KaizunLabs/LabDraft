-- ============================================================================
-- 008 — Supabase Storage buckets and policies
-- ============================================================================
--
-- Prepares storage ahead of any upload UI (requirement 8): avatars,
-- generated PDFs, and attachments.
--
-- Every bucket is PRIVATE. A public bucket serves any object to anyone who
-- learns (or guesses) its URL, with no auth check and no expiry — which is
-- wrong for generated PDFs, since a student's coursework carrying their name
-- and roll number would be permanently world-readable. Access is instead via
-- short-lived signed URLs minted server-side.
--
-- Avatars are private too. They could reasonably be public, and public would
-- cache better; private is chosen because it makes the rule uniform ("no
-- bucket is public") rather than something each future bucket has to get
-- right individually. Relaxing one bucket later is a one-line change.
--
-- PATH CONVENTION, enforced by the policies below:
--     <bucket>/<user-id>/<anything>
-- The first path segment must equal the requester's auth.uid(). This is what
-- makes "users can only touch their own files" true, and every application
-- upload path must follow it.
--
-- NOTE FOR A LATER PHASE: serving these images in the browser requires the
-- Supabase origin in the CSP `img-src` directive, which next.config.mjs does
-- not yet include (it is currently `'self' data: blob:`). Displaying an
-- avatar without that change will be silently blocked by the browser.
-- ============================================================================

-- ─────────────────────────────────────────────────────────────────────────
-- Buckets
-- ─────────────────────────────────────────────────────────────────────────
--
-- ON CONFLICT DO NOTHING so re-running the migration against a project where
-- a bucket already exists is a no-op rather than an error.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  false,
  2097152, -- 2 MB. Avatars are thumbnails; anything larger is a mistake or abuse.
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'exports',
  'exports',
  false,
  26214400, -- 25 MB. A combined lab manual with figures is the large case.
  array['application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'attachments',
  'attachments',
  false,
  10485760, -- 10 MB. Syllabus uploads for bulk parsing.
  array['application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'image/png', 'image/jpeg', 'image/webp',
        'text/plain']
)
on conflict (id) do nothing;

-- allowed_mime_types is declared on every bucket deliberately. Storage
-- checks the declared content type on upload, which stops a bucket meant for
-- images from accepting text/html — an HTML file served from a storage
-- origin is a stored-XSS primitive if that origin is ever treated as
-- same-site.

-- ─────────────────────────────────────────────────────────────────────────
-- Object policies
-- ─────────────────────────────────────────────────────────────────────────
--
-- storage.objects already has RLS enabled by Supabase. These policies are
-- additive and scoped by bucket_id, so they cannot affect any other bucket.
--
-- `(storage.foldername(name))[1]` is the first path segment. Comparing it to
-- auth.uid()::text is what confines each user to their own prefix.

-- ── avatars ──────────────────────────────────────────────────────────────
create policy "avatars_select_own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "avatars_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Replacing an avatar is an UPDATE on the same object path. USING and WITH
-- CHECK both required: without WITH CHECK a user could move their object
-- into another user's prefix.
create policy "avatars_update_own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "avatars_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ── exports ──────────────────────────────────────────────────────────────
--
-- Read and delete only. There is deliberately no INSERT or UPDATE policy for
-- `authenticated`: exports are produced by the server, so allowing a client
-- to write into this bucket would let anyone place arbitrary files in a
-- location the app presents as "your generated documents". Uploads happen
-- via service_role, which bypasses these policies.
create policy "exports_select_own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'exports'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "exports_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'exports'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ── attachments ──────────────────────────────────────────────────────────
--
-- User-uploaded source material, so full CRUD within the user's own prefix.
create policy "attachments_select_own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "attachments_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "attachments_update_own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "attachments_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- No policies are granted to the `anon` role on any bucket. An unauthenticated
-- visitor has no path to storage at all, which is the correct default given
-- guests never upload and never have files of their own.
