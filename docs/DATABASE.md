# LabDraft — Database Schema

Last Updated: 2026-07-27

Supabase Postgres. Six tables in `public`, three Storage buckets, and Row
Level Security on everything.

The guiding rule: **the database is the access boundary, not the application.**
Every table denies by default, and each policy re-opens exactly one operation
for exactly one subject. A bug in a route handler cannot read another user's
rows, because Postgres refuses — not because the handler remembered to filter.

---

## ER diagram

```mermaid
erDiagram
    auth_users ||--|| profiles : "id (CASCADE)"
    profiles ||--|| user_settings : "user_id (CASCADE)"
    profiles ||--o{ usage_counters : "user_id (CASCADE)"
    profiles ||--o{ saved_practicals : "user_id (CASCADE)"
    profiles ||--o{ subscriptions : "user_id (CASCADE)"
    profiles ||--o{ audit_logs : "user_id (SET NULL)"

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
        uuid parent_practical_id FK "v009, nullable"
        uuid updated_by FK "v009, last editor"
        timestamptz last_opened_at "v009"
        practical_visibility visibility "v009, reserved"
        text ai_provider "v009"
        text ai_model "v009"
        int generation_ms "v009"
        int generation_tokens "v009"
        text prompt_version "v009"
        text generation_version "v009"
        text generated_by "v009, = LabDraft"
        text branding_version "v009"
        text watermark_version "v009"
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

### Who may write what

| Table | User reads | User writes | Service-role writes |
|---|---|---|---|
| `profiles` | own | `full_name`, `avatar_url` only | all columns |
| `user_settings` | own | own (full CRUD) | all |
| `usage_counters` | own | **never** | all |
| `saved_practicals` | own | own — insert/update only, **no hard delete** | all |
| `subscriptions` | own | **never** | all |
| `audit_logs` | own | **never** | INSERT only |

---

## Tables

### `profiles`

Identity, one row per account, created by the signup trigger.

Holds **no quota, usage or billing state** — those live in `usage_counters`
and `subscriptions`. The split is deliberate: `profiles` must be
user-updatable so people can change their display name, and every
user-updatable table is one careless future migration away from having its
grants widened. A table with zero write grants cannot be widened by accident.

`avatar_url` stores a Storage **object path**, not a URL, so rotating bucket
configuration does not invalidate every row.

### `user_settings`

Preferences and branding inputs, one row per profile. Split from `profiles`
because preferences are written often and read rarely, while identity is read
constantly and written almost never — keeping them apart keeps the hot table
narrow.

This is where the branding data currently in `localStorage`
(`lib/branding.ts`) moves once accounts exist, so a student's institution name
and logo follow them across devices.

> Mandatory LabDraft attribution on generated documents is applied by the
> export pipeline and is deliberately **not** configurable here.

### `usage_counters`

Quota state — the table that decides what a user is allowed to do, and
therefore the most security-sensitive one after `profiles.role`.

One row per `(user, UTC day)` rather than a running counter with a reset job.
A running counter needs something to reset it, and a missed reset silently
locks every user out; a dated row needs no reset at all, and yesterday's row
becomes history that is useful for support and abuse investigation.

UTC bucketing matches `lib/rate-limit-store.ts`, so the two accounting systems
agree at midnight instead of disagreeing.

### `saved_practicals`

The user library, serving Programming Lab, General Practical and Code Studio
from **one** table. The alternative — a table per generator — forces every
listing query into a growing `UNION` and duplicates the RLS policies once per
table, which is how one of them eventually ends up subtly different.

Fields common to all lab types are real columns (indexable, constrainable);
generator-specific data lives in `metadata` / `generated_result`. Adding a lab
type needs one enum value and no migration.

`deleted_at` is a soft delete, so "delete practical" is recoverable and the
corresponding audit entry still has a row to point at.

### `subscriptions`

Billing state, provider-agnostic (Stripe / Razorpay / Paddle all express the
same lifecycle). Created ahead of any payment integration because retrofitting
it would mean migrating live premium users.

Source of truth for *why* someone is premium; `profiles.role` is the cached
answer the app reads. An expired subscription therefore leaves an auditable
record instead of vanishing when the role flips back.

### `audit_logs`

Append-only security record. See "Append-only enforcement" below.

`user_id` is `ON DELETE SET NULL`, not `CASCADE` — the record of what an
account did must outlive the account, or the log is useless for exactly the
cases it exists for. `actor_email` is a denormalised snapshot so the trail
stays readable after deletion, and carries the attempted address on a failed
login where no account may exist.

---

## RLS policies, and why each exists

Every table runs `ENABLE ROW LEVEL SECURITY` **and** `FORCE ROW LEVEL
SECURITY`. `ENABLE` with no matching policy denies. `FORCE` additionally
subjects the table *owner* to the policies, closing the case where code
running as the owner silently bypasses them. `service_role` holds `BYPASSRLS`
and is unaffected by `FORCE`, which is what lets the admin client maintain
privileged columns.

All policies use `(select auth.uid())` rather than a bare `auth.uid()`. The
subquery form is evaluated once per statement as an InitPlan instead of once
per row — a large difference on any scan.

| Policy | Why it exists |
|---|---|
| `profiles_select_own` | A user reads their own profile. |
| `profiles_select_admin` | Support and moderation need to see any profile. |
| `profiles_update_own` | Edit own profile. `WITH CHECK` repeats `USING` so a user cannot re-key the row onto another user's `id`. |
| *(no profiles INSERT)* | Rows come only from the signup trigger. |
| *(no profiles DELETE)* | Profiles die with `auth.users` via CASCADE. |
| `user_settings_select_own` | Read own preferences. |
| `user_settings_insert_own` | Self-heal if the row is missing. `WITH CHECK` pins `user_id` to the caller. |
| `user_settings_update_own` | Edit own preferences. |
| `user_settings_delete_own` | Reset preferences. |
| `usage_counters_select_own` | Show "7 of 15 generations used today" without a privileged round trip. |
| `usage_counters_select_admin` | Abuse investigation. |
| *(no usage_counters writes)* | **The point of the table.** If a user can write it, every tier limit is advisory — "unlimited generations" is one `UPDATE` away. |
| `saved_practicals_select_own` | Read own library. |
| `saved_practicals_insert_own` | `WITH CHECK` stops a client planting a row in someone else's library — invisible to the attacker afterwards, so never noticed until abused. |
| `saved_practicals_update_own` | Both `USING` and `WITH CHECK`: with only `USING`, a user could reassign `user_id` to another account. |
| `saved_practicals_delete_own` | A user can genuinely remove their own data. |
| *(no saved_practicals admin read)* | Coursework is private. No support workflow needs it; if it ever does, that should be a deliberate service-role action that leaves an audit entry, not an ambient grant. |
| `subscriptions_select_own` | See own plan and renewal date. |
| `subscriptions_select_admin` | Billing support. |
| *(no subscriptions writes)* | Same reasoning as `usage_counters`: a user who can write this grants themselves premium. Webhooks write as service-role. |
| `audit_logs_select_own` | Transparency ("recent account activity") and the honest answer to a data-access request. |
| `audit_logs_select_admin` | Investigation. |
| *(no audit_logs INSERT)* | A client that can write here fabricates its own history — strictly worse than no log. |

### Column-level grants — the part RLS cannot do

RLS decides **which rows**; it cannot express **which columns**. Without
column grants, `profiles_update_own` would happily allow:

```sql
update profiles set role = 'admin' where id = auth.uid();
```

because the row genuinely is the user's own. So:

```sql
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;
```

Postgres enforces this **before** any policy runs. A trigger
(`profiles_guard_privileged_columns`) additionally rejects changes to `role`,
`id` and `created_at` — redundant by design, so that a future migration
widening the grant fails loudly instead of silently re-opening privilege
escalation.

### Append-only enforcement on `audit_logs`

The policies already deny `UPDATE`/`DELETE` to `authenticated`. The
`audit_logs_reject_mutation` trigger extends the guarantee to `service_role`
and the table owner — the two identities that bypass RLS, and therefore the
two that could rewrite history. Without it, "append-only" would mean
"append-only for people who were not going to tamper with it anyway".

`DELETE` is permitted only when `current_user = 'postgres'` — the
migration/maintenance identity, which application code never holds. This
leaves a path for retention and legal erasure without exposing one to the app.

**No retention job is included.** How long security evidence is kept is a
policy decision, and silently discarding it after N days by default is the
wrong answer to make on someone's behalf.

---

## Indexes, and why each exists

| Index | Table | Why |
|---|---|---|
| `profiles_email_lower_idx` | profiles | Case-insensitive email lookup for support and dedup. Not `UNIQUE` — `auth.users` already enforces that, and duplicating it would make the signup trigger fail on legitimate provider-linking. |
| `profiles_role_idx` *(partial)* | profiles | Tier counts for admin dashboards. Excludes `student`, the overwhelming majority, so it costs almost no write throughput. |
| `usage_counters` **PK** `(user_id, usage_date)` | usage_counters | Uniqueness *and* the lookup index in one object. `user_id` leads because every read is "this user, this day". |
| `usage_counters_usage_date_idx` | usage_counters | Retention pruning scans by date with no `user_id` predicate, which the PK ordering cannot serve. |
| `saved_practicals_user_recent_idx` *(partial)* | saved_practicals | The library listing. `created_at DESC` matches the sort so the planner walks the index instead of sorting; the partial `WHERE deleted_at IS NULL` keeps soft-deleted rows out of the index entirely. |
| `saved_practicals_user_favorites_idx` *(partial)* | saved_practicals | Favorites view. Partial on both conditions, so it contains only displayable rows. |
| `saved_practicals_user_lab_type_idx` *(partial)* | saved_practicals | "Show only Code Studio" filtering. |
| `saved_practicals_deleted_at_idx` *(partial)* | saved_practicals | Purge sweeps — indexes only the rows the job looks for. |
| `subscriptions_user_id_idx` | subscriptions | Entitlement lookup on sign-in. |
| `subscriptions_external_id_key` *(unique, partial)* | subscriptions | **Makes webhook handling idempotent.** Providers retry aggressively and deliver out of order; without it a retried `subscription.created` creates a second active subscription. |
| `subscriptions_one_active_per_user` *(unique, partial)* | subscriptions | At most one live subscription per user, so "is this user premium?" has exactly one answer. History accumulates freely. |
| `subscriptions_period_end_idx` *(partial)* | subscriptions | Expiry sweeps to demote lapsed users. |
| `audit_logs_user_recent_idx` | audit_logs | Account history; first query in any investigation. |
| `audit_logs_event_recent_idx` | audit_logs | "All failed logins in the last hour" — no `user_id` predicate, so the index above cannot serve it. |
| `audit_logs_created_at_idx` | audit_logs | Time-range exports and retention. |
| `audit_logs_ip_idx` *(partial)* | audit_logs | Correlating one address across accounts — catches one person farming many free accounts. |

---

## Storage

Three **private** buckets. A public bucket serves any object to anyone who
learns its URL, with no auth check and no expiry — wrong for generated PDFs
carrying a student's name and roll number. Access is via short-lived signed
URLs minted server-side.

| Bucket | Limit | Types | Writes |
|---|---|---|---|
| `avatars` | 2 MB | png, jpeg, webp, gif | user |
| `exports` | 25 MB | pdf, docx | **service-role only** |
| `attachments` | 10 MB | pdf, docx, xlsx, images, txt | user |

Path convention, enforced by policy: `<bucket>/<user-id>/<anything>`. The
first segment must equal `auth.uid()`.

`exports` has no user INSERT/UPDATE policy — the server produces those files,
so letting clients write there would allow arbitrary files in a location the
app presents as "your generated documents".

`allowed_mime_types` is declared on every bucket: it stops an image bucket
accepting `text/html`, which is a stored-XSS primitive if the storage origin
is ever treated as same-site.

> **Pending:** displaying these images in the browser requires the Supabase
> origin in the CSP `img-src` directive. `next.config.mjs` currently has
> `img-src 'self' data: blob:`, so avatars will be silently blocked until that
> is updated.

---

## Operational contract: granting admin

`is_admin()` reads `app_metadata.role` from the request JWT, **not**
`profiles.role`. A policy on `profiles` that calls a function which selects
from `profiles` causes infinite RLS recursion, reported as a confusing "stack
depth exceeded" at query time.

Consequence: granting admin requires **two** privileged writes —
`profiles.role` *and* `app_metadata.role` via the Supabase Admin API. Updating
the table alone grants nothing until the next token refresh. That is
deliberate: it keeps admin checks recursion-free and makes escalation require
two separate service-role actions rather than one table update.

---

## Applying and rolling back

```bash
supabase db push
```

Rollback files live in `supabase/migrations/rollback/`, applied in **descending**
order. They are reversible in the schema sense, not the data sense — dropping
a table drops its rows. See that directory's README before running any of them
against a database that has served real traffic.

---

# Verification

```bash
npm run test:db
```

Executes every migration against **real PostgreSQL** — PGlite, which is
Postgres compiled to WASM, so no Docker or running server is required — then
asserts the behaviour the migrations claim, and finally runs the rollbacks.

`supabase/tests/scaffold.sql` recreates the parts of a Supabase project the
migrations depend on: the `auth` and `storage` schemas, `auth.uid()` /
`auth.jwt()`, `storage.foldername()`, and the three roles PostgREST switches
between (`anon`, `authenticated`, `service_role`).

**Why the harness impersonates roles.** A Postgres superuser bypasses RLS
unconditionally — even on a table marked `FORCE ROW LEVEL SECURITY`. An "RLS
test" run on the default connection would pass regardless of what the policies
said. Every isolation assertion therefore runs after `SET ROLE authenticated`
with a simulated JWT, which is how PostgREST executes a real request.

| Section | Covers |
|---|---|
| 2 | All 10 migrations execute in order |
| 3 | Tables, RLS enabled **and** forced, migration-009 columns |
| 4 | Signup trigger; injected `role: admin` in user metadata is **ignored** |
| 5 | Column grants **and** the trigger backstop block role escalation |
| 6 | Cross-user isolation; `anon` denied at the GRANT layer |
| 7 | Users cannot write their own quota; `increment_usage` is service-role only |
| 8 | Audit log append-only — even `service_role` cannot UPDATE or DELETE |
| 9 | Users cannot hard-delete; service-role purge path works |
| 10 | Buckets private, mime-constrained, per-user prefix confinement |
| 11 | All rollbacks apply; tables and types dropped; **buckets preserved** |

**What it does not prove:** the behaviour of Supabase's own auth and storage
*services*, which are scaffolded rather than emulated. Those remain contract
assumptions — most notably that Supabase grants `service_role` full access to
`public` during project bootstrap, which is why the migrations only ever
revoke from `anon` and `authenticated`.

---

# Flows

## Trigger flow

```mermaid
flowchart TD
    A["INSERT into auth.users<br/>(any sign-in method)"] --> B["on_auth_user_created<br/>AFTER INSERT"]
    B --> C["handle_new_user()<br/>SECURITY DEFINER, search_path = ''"]
    C --> D["INSERT profiles<br/>role = 'student' (hardcoded)"]
    C --> E["INSERT user_settings<br/>(defaults)"]
    D -.->|ON CONFLICT DO NOTHING| F["Idempotent —<br/>replayed webhook is a no-op"]
    E -.->|ON CONFLICT DO NOTHING| F

    G["UPDATE profiles"] --> H["profiles_guard_privileged_columns<br/>BEFORE UPDATE"]
    H -->|role/id/created_at changed<br/>AND not service_role| I["RAISE insufficient_privilege"]
    H -->|otherwise| J["set_updated_at<br/>BEFORE UPDATE"]

    K["UPDATE saved_practicals"] --> L["saved_practicals_set_updated_by<br/>stamps auth.uid()"]
    L --> M["set_updated_at"]

    N["UPDATE/DELETE audit_logs"] --> O["audit_logs_reject_mutation"]
    O -->|UPDATE, any role| P["RAISE — always blocked"]
    O -->|DELETE, current_user ≠ postgres| P
    O -->|DELETE as postgres| Q["Allowed —<br/>retention / legal erasure"]
```

Key point: `handle_new_user()` runs `AFTER INSERT`, so a failure inside it
cannot roll back account creation itself. A user always gets an account; in
the worst case they get one without a profile row, which is recoverable.

## Authentication flow

```mermaid
sequenceDiagram
    participant B as Browser
    participant M as middleware.ts
    participant R as app/auth/*
    participant S as Supabase Auth
    participant D as Postgres

    Note over B,S: Sign-in (OAuth / magic link / email)
    B->>S: signInWithOAuth / signInWithOtp (PKCE)
    Note right of B: verifier stored in httpOnly cookie
    S-->>B: redirect ?code=...
    B->>R: GET /auth/callback?code=&next=
    R->>R: safeRedirectPath(next) — reject external
    R->>S: exchangeCodeForSession(code)
    Note right of R: fresh token pair —<br/>overwrites any prior session<br/>(fixation defence)
    S-->>R: session cookies
    R-->>B: 302 → SITE_URL + safe path
    S->>D: INSERT auth.users (first time only)
    D->>D: on_auth_user_created → profile + settings

    Note over B,D: Every subsequent request
    B->>M: page request (sb-* cookies)
    M->>M: no sb-* cookie? return early (guests pay nothing)
    M->>S: auth.getUser() — verifies JWT
    S-->>M: user or null
    M-->>B: response + refreshed cookies

    Note over B,D: Protected action
    B->>R: request
    R->>S: requireUser() → getUser()
    R->>D: query as authenticated (RLS applies)
```

`getUser()` is used everywhere, never `getSession()`. `getSession()` decodes
the cookie without verifying it, so anything that can write a cookie satisfies
it.

## RLS flow

```mermaid
flowchart TD
    A["Query arrives"] --> B{"Which DB role?"}
    B -->|service_role| C["BYPASSRLS —<br/>policies skipped entirely"]
    B -->|anon| D["No policies grant anon<br/>anything → 0 rows"]
    B -->|authenticated| E{"Column privileges<br/>(GRANT)"}
    E -->|"UPDATE role → denied"| F["ERROR: permission<br/>denied for column"]
    E -->|allowed| G{"RLS policy exists<br/>for this operation?"}
    G -->|no| H["DENY — deny-by-default"]
    G -->|yes| I{"USING clause<br/>auth.uid() = user_id"}
    I -->|false| J["Row invisible"]
    I -->|true| K{"WITH CHECK<br/>(INSERT/UPDATE)"}
    K -->|false| L["ERROR: violates<br/>row-level security"]
    K -->|true| M{"Trigger guard"}
    M -->|rejects| N["RAISE"]
    M -->|passes| O["Row returned / written"]

    style C fill:#7f1d1d,color:#fff
    style F fill:#7f1d1d,color:#fff
    style H fill:#7f1d1d,color:#fff
```

Three independent layers must all pass: **column grants** (which columns),
**RLS policies** (which rows), **trigger guards** (which transitions). Any one
of them alone would be defeatable; together, a bug in one is not a breach.

## Storage flow

```mermaid
flowchart LR
    A["Client wants to<br/>display an avatar"] --> B["Server: createSignedUrl<br/>(short TTL)"]
    B --> C{"storage.objects RLS"}
    C -->|"foldername[1] ≠ auth.uid()"| D["Denied"]
    C -->|matches| E["Signed URL returned"]
    E --> F["Browser fetches"]
    F --> G{"CSP img-src"}
    G -->|"Supabase origin<br/>NOT listed"| H["BLOCKED — pending"]
    G -->|listed| I["Rendered"]

    J["Server generates PDF"] --> K["Upload as service_role<br/>to exports/&lt;uid&gt;/"]
    K --> L["User may SELECT + DELETE<br/>but never INSERT"]

    style H fill:#7f1d1d,color:#fff
    style D fill:#7f1d1d,color:#fff
```

Every bucket is private; the path's first segment must equal `auth.uid()`.
The CSP gap is real and outstanding — see the pending note above.

---

# Versioning and collaboration (migration 009)

## Revision model

`parent_practical_id` points at the **original**, not the previous version —
a flat fan rather than a linked list:

```
original (v1, parent=NULL)
 ├── revision (v2, parent=original)
 ├── revision (v3, parent=original)
 └── revision (v4, parent=original)
```

Walking a linked list to collect a history is a recursive CTE; a flat
reference is one indexed lookup on `saved_practicals_lineage_idx`, and history
is always read as a whole set. `ON DELETE SET NULL` so removing an original
never destroys its revisions.

`updated_by` is deliberately separate from `user_id`. Today they are almost
always the same person — but keeping "owner" and "last editor" as distinct
concepts from the start means collaboration needs no column reinterpretation.

## Why collaboration will not require a redesign

Ownership stays on `saved_practicals.user_id` and never moves. Adding
collaboration means:

1. a new `practical_collaborators (practical_id, user_id, permission)` table;
2. one extra `OR EXISTS (...)` branch in the SELECT/UPDATE policies;
3. honouring `visibility`, which already exists and is indexed.

No existing row, column or index changes. The failure mode this avoids is
remodelling ownership into a membership table later, which would require
migrating every row and rewriting every policy.

## Soft delete — and the obligation it creates

Migration 009 **withdrew** the owner's `DELETE` policy. User-initiated
deletion is now `UPDATE ... SET deleted_at = now()`, so an accident is
recoverable and admin recovery stays possible.

> ⚠️ **This removes the only path by which a user could erase their own
> content directly.** Under GDPR/DPDP a deletion request must still be
> honourable, so a service-role purge path is now **required, not optional**,
> and should land before launch. Right now the schema can retain data a user
> has asked to be rid of.

## AI and branding provenance

Real columns, not keys inside `metadata`, because `GROUP BY` over a jsonb key
cannot use a plain btree index or keep column statistics — aggregate queries
would degrade to full scans as the table grows.

| Column | Purpose |
|---|---|
| `ai_provider`, `ai_model` | Which model produced this — traces a quality regression to a model switch |
| `generation_ms` | Latency tracking (p50/p95 over a window) |
| `generation_tokens` | Optional; cost attribution |
| `prompt_version` | Traces a regression to a prompt change rather than guessing |
| `generation_version` | Pipeline version (schema shape, parser, normaliser) |
| `generated_by` | Always `'LabDraft'`, CHECK-constrained — attribution is a product requirement, not a per-row preference |
| `branding_version`, `watermark_version` | Lets a re-export reproduce the exact branding a document originally carried |
