# LabDraft — Database Schema

Last Updated: 2026-10-01

Supabase Postgres. Eight primary tables in `public`, three Storage buckets, 15 migrations, and Row Level Security (RLS) forced throughout.

The guiding rule: **the database is the access boundary, not the application.**
Every table denies by default, and each policy re-opens exactly one operation for exactly one subject. A bug in a route handler cannot read another user's rows, because Postgres refuses.

Production activity is maintained by a daily, protected Vercel Cron request that performs one minimal read through the existing anonymous/RLS client. It creates no users or sessions, writes no rows, and does not require the service-role key.

## v2.0.7 database changes

The accounting and save work continues to use the existing `usage_counters`, `increment_usage`, `saved_practicals`, and `latest_practicals` objects. Migration 015 is an additive catalog-data migration: it inserts ten global subject rows and does not alter tables, RLS, grants, functions, storage, or existing rows.

- Each successful Engineering/General logical request counts one generation, including each successful bulk item. Invalid requests, failed responses, and manual completion do not increment it. A successful user-initiated retry counts as a new logical request; internal provider retry/failover does not double-count. Code Studio counts its successful runs separately.
- Writes use the server-only service-role client and the existing atomic RPC, with a 2.5-second bound. Accounting is best-effort: an unavailable writer must not discard a generated result. Live accounting requires secure credential configuration and before/after verification; historical unrecorded generation counts cannot be reconstructed from saved items.
- Monthly generations sum authenticated daily rows from the first UTC date of this calendar month up to, excluding, the first date of the next month.
- Explicit saves use the authenticated RLS client. A client-generated UUID is stable across network retries; an existing ID is returned only when owned by the caller. A new result snapshot receives a new identity. Generation does not imply saving.

---

## ER Diagram

```mermaid
erDiagram
    auth_users ||--|| profiles : "id (CASCADE)"
    profiles ||--|| user_settings : "user_id (CASCADE)"
    profiles ||--o{ usage_counters : "user_id (CASCADE)"
    profiles ||--o{ saved_practicals : "user_id (CASCADE)"
    profiles ||--o{ subscriptions : "user_id (CASCADE)"
    profiles ||--o{ audit_logs : "user_id (SET NULL)"
    profiles ||--o{ subjects : "user_id (CASCADE, custom subjects)"

    subject_branches ||--o{ subjects : "branch_id (RESTRICT)"

    auth_users {
        uuid id PK
        text email
        jsonb raw_app_meta_data
    }

    profiles {
        uuid id PK "= auth.users.id"
        text email
        text full_name
        text avatar_url "storage path"
        text provider "google|github|email"
        user_role role "default student"
        timestamptz created_at
        timestamptz updated_at
        timestamptz last_login
    }

    user_settings {
        uuid user_id PK
        text institution_name
        text institution_logo_path
        text student_name
        text roll_number
        text enrolment_number
        text course
        text department
        text semester
        jsonb default_sections
        jsonb preferences
        text theme
    }

    usage_counters {
        uuid user_id PK "composite"
        date usage_date PK "composite, UTC"
        int generations
        int code_studio_runs
        int exports_pdf
        int exports_docx
        int saves
    }

    saved_practicals ||--o{ saved_practicals : "parent_practical_id (revisions)"

    saved_practicals {
        uuid id PK
        uuid user_id FK "owner"
        lab_type lab_type
        text title
        text subject
        text language
        text prompt
        jsonb generated_result
        jsonb metadata
        bool is_favorite
        timestamptz deleted_at "soft delete"
        int version_number "v009"
        uuid parent_practical_id FK "nullable"
        uuid updated_by FK "last editor"
        timestamptz last_opened_at
        practical_visibility visibility
        text ai_provider
        text ai_model
        int generation_ms
        int generation_tokens
        text prompt_version
        text generation_version
        text generated_by "= LabDraft"
        text branding_version
        text watermark_version
    }

    subject_branches {
        text id PK "e.g. cse, ece, mech"
        text name
        text code
        int display_order
        timestamptz created_at
    }

    subjects {
        uuid id PK
        text branch_id FK "subject_branches.id"
        text name
        text code
        text_array aliases "abbreviations, search keys"
        text_array default_sections
        uuid user_id FK "NULL = global catalog, set = custom user subject"
        bool is_custom
        timestamptz created_at
    }

    subscriptions {
        uuid id PK
        uuid user_id FK
        subscription_status status
        text provider
        text plan
        text external_customer_id
        text external_subscription_id
        timestamptz current_period_end
    }

    audit_logs {
        bigint id PK
        uuid user_id FK "nullable"
        audit_event event
        text actor_email "snapshot"
        inet ip_address
        text user_agent
        text target_id
        jsonb metadata
        timestamptz created_at
    }
```

---

## Tables Overview & Write Permissions

| Table | User Reads | User Writes | Service-Role Writes |
|---|---|---|---|
| `profiles` | Own row | `full_name`, `avatar_url` | All columns |
| `user_settings` | Own row | Full CRUD (own row) | All columns |
| `usage_counters` | Own row | **Never** | All columns |
| `saved_practicals` | Own row | Own rows — insert/update (soft delete via `deleted_at`) | All columns |
| `subject_branches` | All authenticated & anon | **Never** | All columns |
| `subjects` | Global (`user_id IS NULL`) + Own (`user_id = auth.uid()`) | Custom subjects (`user_id = auth.uid()`) | All columns |
| `subscriptions` | Own row | **Never** | All columns |
| `audit_logs` | Own row | **Never** | INSERT only |

---

## Migration History (15 Migrations)

All migrations live in `supabase/migrations/` with exact matching rollback scripts in `supabase/migrations/rollback/`.

Production project `vccygiaisrdbrzboehay` was reconciled on 2026-09-28 after
the Git-connected branch reported `user_role already exists`. The live schema
already matched all 14 tracked migrations, but
`supabase_migrations.schema_migrations` was empty. After an object-level audit
and a clean 143-check replay, only the 14 missing migration timestamps were
marked applied and the branch was rebased. No migration SQL was rerun and no
application row, schema object, grant, policy, or Auth setting changed.

| # | Migration File | Description | Key Features & Objects |
|---|---|---|---|
| 001 | `20260727120000_auth_foundation.sql` | Supabase Auth integration | Identity hooks, `user_role` enum, auth triggers |
| 002 | `20260727120100_profiles.sql` | Profile management | `profiles` table, column-level UPDATE security |
| 003 | `20260727120200_user_settings.sql` | Per-user preferences | Branding inputs, institution details, section defaults |
| 004 | `20260727120300_usage_counters.sql` | Quota & spend tracking | UTC day composite primary key, rate accounting |
| 005 | `20260727120400_saved_practicals.sql` | Core practicals library | `saved_practicals` table, soft deletes, index structure |
| 006 | `20260727120500_subscriptions.sql` | Billing state schema | Provider-agnostic subscription lifecycle & indices |
| 007 | `20260727120600_audit_logs.sql` | Audit logging system | Append-only audit trail, mutation trigger block |
| 008 | `20260727120700_storage.sql` | Storage bucket security | RLS rules for `avatars`, `exports`, `attachments` |
| 009 | `20260727130000_practical_versioning_and_metadata.sql` | Versioning & lineage | `parent_practical_id`, `version_number`, AI metadata |
| 010 | `20260727130100_analytics_indexes.sql` | Performance indexes | Index optimization for library filtering & search |
| 011 | `20260727140000_practical_api_support.sql` | Saved practicals v1 API | REST API support functions, batch sync & hard purge |
| 012 | `20260727150000_revision_support.sql` | Revision history & diff | Lineage lookup function, revision recovery helpers |
| 013 | `20260727160000_library_support.sql` | Library UX helpers | Favourites toggling, `last_opened_at` tracking |
| 014 | `20260807120000_subject_catalog.sql` | Subject Catalog & custom subjects | `subject_branches` (18 branches), `subjects` (268 global rows), custom subject ownership model, RLS rules |
| 015 | `20261001053733_expand_subject_catalog.sql` | Subject catalog expansion | 10 additive global rows for image processing, Python OOP, cybersecurity, privacy, cloud, IoT, and AI security |

---

## Detailed Breakdown: Subject Catalog (Migrations 014–015)

Migration 014 establishes the global catalog and user-custom subject model. Migration 015 adds ten global subjects without changing that model:

1. **`subject_branches`**:
   - 18 core branches (e.g. Computer Science, Information Technology, Electrical & Electronics, Mechanical, Applied Sciences, Life Sciences).
   - Global read access for all authenticated and anonymous users (`user_id` not applicable).
2. **`subjects`**:
   - Stores 278 global verified subjects seeded with official codes, search aliases (e.g. `DAA`, `OOP`, `SEPM`, `DSA`), and recommended section sets.
   - **Nullable Ownership Model**:
     - Global rows have `user_id IS NULL` and `is_custom = false`.
     - User custom subjects have `user_id = auth.uid()` and `is_custom = true`.
3. **RLS Policies**:
   - `subjects_select_policy`: Users can SELECT rows where `user_id IS NULL` OR `user_id = (select auth.uid())`.
   - `subjects_insert_policy`: Users can INSERT custom subjects provided `WITH CHECK (user_id = (select auth.uid()) AND is_custom = true)`.
   - `subjects_update_delete_policy`: Users can UPDATE or DELETE only their own custom subjects (`user_id = (select auth.uid())`).
   - **Self-Promotion Prevention**: Normal authenticated users cannot set `user_id = NULL` or `is_custom = false`, preventing unauthorized promotion of custom subjects into the global catalog.

---

## Row Level Security & Column Privilege Model

Every table runs `ENABLE ROW LEVEL SECURITY` **and** `FORCE ROW LEVEL SECURITY`.

- `ENABLE`: Denies all access by default unless explicitly granted by a policy.
- `FORCE`: Subjects table owners to policy evaluation.
- `auth.uid()` vs `(select auth.uid())`: Evaluated once per statement as an InitPlan subquery rather than per row.

### Column-Level Security Guards

To prevent unauthorized column updates (such as a user setting `role = 'admin'` on `profiles`), Postgres column grants are strictly enforced:

```sql
REVOKE ALL ON public.profiles FROM anon, authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (full_name, avatar_url) ON public.profiles TO authenticated;
```

A trigger backstop (`profiles_guard_privileged_columns`) additionally aborts any attempt to modify `role`, `id`, or `created_at`.

---

## Storage Architecture

Three private Supabase storage buckets are configured with path prefix isolation: `<bucket>/<user_id>/<file>`:

- `avatars`: User profile photos (2 MB limit, PNG/JPEG/WebP).
- `exports`: Generated lab manual PDF/DOCX files (25 MB limit, service-role write only).
- `attachments`: Input syllabus attachments (10 MB limit).

---

## Verification & Test Harness

Run database migration & RLS verification using:

```bash
npm run test:db
```

This executes all 14 migrations and rollbacks against a WASM PostgreSQL engine (`@electric-sql/pglite`) in an isolated environment, asserting RLS isolation, trigger execution, and rollback cleanliness.

The isolated replay proves repository migration order and behavior. It does
not replace a live-state audit before repairing production migration history.
