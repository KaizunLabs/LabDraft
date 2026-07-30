-- ============================================================================
-- ROLLBACK 008 — storage policies
-- ============================================================================
--
-- Drops the access policies only. The buckets and their objects are left
-- intact on purpose: deleting a bucket deletes every file in it, including
-- users' avatars and generated PDFs, which is data this migration never
-- created and must not remove as a side effect of a schema rollback.
--
-- To remove the buckets as well, uncomment the block at the end — and note
-- that it fails while objects remain, which is the intended guard.
-- ============================================================================

drop policy if exists "avatars_select_own" on storage.objects;
drop policy if exists "avatars_insert_own" on storage.objects;
drop policy if exists "avatars_update_own" on storage.objects;
drop policy if exists "avatars_delete_own" on storage.objects;

drop policy if exists "exports_select_own" on storage.objects;
drop policy if exists "exports_delete_own" on storage.objects;

drop policy if exists "attachments_select_own" on storage.objects;
drop policy if exists "attachments_insert_own" on storage.objects;
drop policy if exists "attachments_update_own" on storage.objects;
drop policy if exists "attachments_delete_own" on storage.objects;

-- DESTRUCTIVE — deletes every stored avatar, export and attachment.
-- Uncomment only when you have decided that is what you want.
--
-- delete from storage.objects where bucket_id in ('avatars', 'exports', 'attachments');
-- delete from storage.buckets where id in ('avatars', 'exports', 'attachments');
