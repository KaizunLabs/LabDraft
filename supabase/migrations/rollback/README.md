# Rollback migrations

One `down` file per forward migration, named to match. Apply them in
**descending numeric order** — each one assumes everything created after it is
already gone, because of the foreign keys between tables.

```
008_storage → 007_audit_logs → 006_subscriptions → 005_saved_practicals
→ 004_usage_counters → 003_user_settings → 002_profiles → 001_auth_foundation
```

## Read this before running any of them

**These are reversible in the schema sense, not in the data sense.** Dropping
a table drops its rows. On an empty or development database that is exactly
what you want. On a database with real users it destroys their saved
practicals, their usage history and their audit trail, and no `down` file can
bring that back.

So, before rolling anything back on a database that has ever served real
traffic:

```bash
supabase db dump --data-only -f backup-$(date +%F).sql
```

Two rollbacks are deliberately incomplete, because completing them would
destroy data that the forward migration never created:

- **008 (storage)** drops the access policies but leaves the buckets and every
  uploaded file in place. Deleting a bucket deletes its objects — users'
  avatars and generated PDFs. The bucket deletion is included but commented
  out, so removing them is a deliberate act rather than a side effect of a
  rollback.
- **002 (profiles)** does not touch `auth.users`. Accounts are owned by
  Supabase Auth, not by these migrations, so rolling back the schema must not
  delete anyone's login.

## Ordering constraint

`001_auth_foundation` drops the enum types. Postgres refuses to drop a type
that any column still uses, so it must run last — that refusal is a useful
safety net, not an obstacle. If it errors, a table from a later migration is
still present and should be rolled back first.
