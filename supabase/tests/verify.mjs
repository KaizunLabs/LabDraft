/**
 * Migration verification harness.
 *
 * Executes every migration in supabase/migrations against real PostgreSQL
 * (PGlite — Postgres compiled to WASM, no Docker required), then asserts the
 * behaviour the migrations claim: RLS isolation, trigger logic, privilege
 * boundaries, append-only enforcement, storage confinement and rollback.
 *
 *   node supabase/tests/verify.mjs
 *
 * ## Why this runs as `authenticated`, not as the connection owner
 *
 * A Postgres superuser bypasses row-level security unconditionally — even on
 * a table marked FORCE ROW LEVEL SECURITY. Any "RLS test" written against the
 * default PGlite connection would therefore pass no matter what the policies
 * said, which is worse than no test at all. Every isolation assertion below
 * runs after `SET ROLE authenticated` with a simulated JWT, which is exactly
 * how PostgREST executes a real request.
 *
 * ## What this does and does not prove
 *
 * Proves: the SQL is valid, the objects are created, the policies and
 * triggers actually enforce what they claim, and the rollback is clean.
 *
 * Does not prove: behaviour of Supabase's own auth/storage services, which
 * are scaffolded here (see scaffold.sql) rather than emulated. Those are
 * contract assumptions, and they are called out in the summary.
 */

import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = join(HERE, "..", "migrations");
const ROLLBACK_DIR = join(MIGRATIONS_DIR, "rollback");

const USER_A = "11111111-1111-1111-1111-111111111111";
const USER_B = "22222222-2222-2222-2222-222222222222";

let passed = 0;
let failed = 0;
const failures = [];

function ok(label) {
  passed++;
  console.log(`  [32mPASS[0m  ${label}`);
}

function bad(label, detail) {
  failed++;
  failures.push(`${label} :: ${detail}`);
  console.log(`  [31mFAIL[0m  ${label}\n        ${detail}`);
}

function section(title) {
  console.log(`\n[1m${title}[0m`);
}

const db = new PGlite();

const exec = (sql) => db.exec(sql);
const query = (sql, params) => db.query(sql, params);

/** Impersonate a user exactly as PostgREST would: claims, then SET ROLE. */
async function asUser(userId, role = "authenticated") {
  await exec("reset role");
  const claims = JSON.stringify({ sub: userId, role });
  await query("select set_config('request.jwt.claims', $1, false)", [claims]);
  await exec(`set role ${role}`);
}

async function asAnon() {
  await exec("reset role");
  await query("select set_config('request.jwt.claims', $1, false)", [
    JSON.stringify({ role: "anon" })
  ]);
  await exec("set role anon");
}

async function asServiceRole() {
  await exec("reset role");
  await query("select set_config('request.jwt.claims', $1, false)", [
    JSON.stringify({ role: "service_role" })
  ]);
  await exec("set role service_role");
}

async function asOwner() {
  await exec("reset role");
  await query("select set_config('request.jwt.claims', '', false)");
}

/** Asserts a statement is REJECTED. Used for every privilege boundary. */
async function mustFail(label, sql, params) {
  try {
    await query(sql, params);
    bad(label, "statement succeeded but should have been denied");
  } catch (err) {
    ok(`${label}  [90m(${err.message.split("\n")[0].slice(0, 70)})[0m`);
  }
}

async function mustSucceed(label, sql, params) {
  try {
    await query(sql, params);
    ok(label);
  } catch (err) {
    bad(label, err.message.split("\n")[0]);
  }
}

async function expectRows(label, sql, params, expected) {
  try {
    const res = await query(sql, params);
    const n = res.rows.length;
    if (n === expected) ok(`${label} (${n} row${n === 1 ? "" : "s"})`);
    else bad(label, `expected ${expected} row(s), got ${n}`);
  } catch (err) {
    bad(label, err.message.split("\n")[0]);
  }
}

async function expectValue(label, sql, params, expected) {
  try {
    const res = await query(sql, params);
    const actual = res.rows[0] ? Object.values(res.rows[0])[0] : undefined;
    if (String(actual) === String(expected)) ok(`${label} = ${actual}`);
    else bad(label, `expected ${expected}, got ${actual}`);
  } catch (err) {
    bad(label, err.message.split("\n")[0]);
  }
}

// ════════════════════════════════════════════════════════════════════════
async function main() {
  console.log("[1mLabDraft — migration verification (PGlite / PostgreSQL)[0m");
  const version = await query("select version()");
  console.log(`  ${version.rows[0].version.split(",")[0]}\n`);

  // ── 1. Scaffold ───────────────────────────────────────────────────────
  section("1. Supabase scaffold");
  try {
    await exec(readFileSync(join(HERE, "scaffold.sql"), "utf8"));
    ok("auth + storage schemas, roles, helper functions");
  } catch (err) {
    bad("scaffold", err.message);
    return finish();
  }

  // ── 2. Migration execution ────────────────────────────────────────────
  section("2. Migration execution");
  const migrations = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of migrations) {
    try {
      await exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
      // Match a fresh local Supabase database without implicit service-role table grants.
      if (file === "20260727120300_usage_counters.sql") {
        await exec("revoke all on public.usage_counters from service_role");
      } else if (file === "20260727120500_subscriptions.sql") {
        await exec("revoke all on public.subscriptions from service_role");
      }
      ok(file);
    } catch (err) {
      bad(file, err.message.split("\n")[0]);
      return finish();
    }
  }

  // ── 3. Schema shape ───────────────────────────────────────────────────
  section("3. Schema objects");
  await asOwner();
  for (const t of [
    "profiles",
    "user_settings",
    "usage_counters",
    "saved_practicals",
    "subscriptions",
    "pdf_downloads",
    "pdf_ad_rewards",
    "audit_logs"
  ]) {
    await expectValue(
      `table public.${t} exists`,
      "select count(*) from information_schema.tables where table_schema='public' and table_name=$1",
      [t],
      1
    );
  }
  await expectValue(
    "every public table has RLS enabled AND forced",
    `select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
     where n.nspname='public' and c.relkind='r' and not (c.relrowsecurity and c.relforcerowsecurity)`,
    [],
    0
  );
  await expectValue(
    "versioning + AI metadata columns present (migration 009)",
    `select count(*) from information_schema.columns
     where table_name='saved_practicals' and column_name in
     ('version_number','parent_practical_id','updated_by','last_opened_at','visibility',
      'ai_provider','ai_model','generation_ms','generation_tokens','prompt_version',
      'generation_version','generated_by','branding_version','watermark_version')`,
    [],
    14
  );

  // ── 4. Signup trigger ─────────────────────────────────────────────────
  section("4. Trigger verification");
  await asOwner();
  await mustSucceed(
    "insert auth.users fires handle_new_user",
    `insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data)
     values ($1, 'a@labdraft.in', '{"full_name":"Student A"}', '{"provider":"google"}')`,
    [USER_A]
  );
  await expectValue(
    "profile auto-created",
    "select count(*) from public.profiles where id=$1",
    [USER_A],
    1
  );
  await expectValue(
    "user_settings auto-created",
    "select count(*) from public.user_settings where user_id=$1",
    [USER_A],
    1
  );
  await expectValue(
    "full_name copied from metadata",
    "select full_name from public.profiles where id=$1",
    [USER_A],
    "Student A"
  );
  await expectValue(
    "provider read from app_metadata",
    "select provider from public.profiles where id=$1",
    [USER_A],
    "google"
  );

  // The escalation attempt this trigger exists to stop.
  await mustSucceed(
    "signup with role=admin injected into user metadata",
    `insert into auth.users (id, email, raw_user_meta_data)
     values ($1, 'b@labdraft.in', '{"full_name":"Student B","role":"admin"}')`,
    [USER_B]
  );
  await expectValue(
    "[1minjected role IGNORED — forced to student[0m",
    "select role from public.profiles where id=$1",
    [USER_B],
    "student"
  );

  await expectValue(
    "handle_new_user is idempotent (ON CONFLICT)",
    `select count(*) from public.profiles where id=$1`,
    [USER_B],
    1
  );

  // ── 5. Privileged column protection ───────────────────────────────────
  section("5. Privilege escalation resistance");
  await asUser(USER_A);
  await mustFail(
    "authenticated CANNOT update profiles.role (column grant)",
    "update public.profiles set role='admin' where id=$1",
    [USER_A]
  );
  await mustSucceed(
    "authenticated CAN update own full_name",
    "update public.profiles set full_name='Renamed' where id=$1",
    [USER_A]
  );

  // Column grants are the primary defence; the trigger is the backstop for a
  // future migration that widens them. Exercise the backstop directly.
  await asOwner();
  await exec("grant update (role) on public.profiles to authenticated");
  await asUser(USER_A);
  await mustFail(
    "[1mtrigger guard blocks role change even WITH column grant[0m",
    "update public.profiles set role='admin' where id=$1",
    [USER_A]
  );
  await asOwner();
  await exec("revoke update (role) on public.profiles from authenticated");

  // ── 6. Cross-user isolation ───────────────────────────────────────────
  section("6. Cross-user isolation (RLS)");
  await asOwner();
  await exec(`
    insert into public.saved_practicals (user_id, lab_type, title, generated_result)
    values ('${USER_A}', 'programming', 'A private practical', '{"aim":"x"}');
    insert into public.saved_practicals (user_id, lab_type, title, generated_result)
    values ('${USER_B}', 'programming', 'B private practical', '{"aim":"y"}');
    insert into public.usage_counters (user_id, generations) values ('${USER_A}', 7);
    insert into public.usage_counters (user_id, generations) values ('${USER_B}', 3);
  `);

  await asUser(USER_A);
  await expectRows("A sees only own profile", "select * from public.profiles", [], 1);
  await expectRows(
    "A sees only own saved practicals",
    "select * from public.saved_practicals",
    [],
    1
  );
  await expectRows(
    "[1mA cannot read B's practical by explicit id[0m",
    "select * from public.saved_practicals where user_id=$1",
    [USER_B],
    0
  );
  await expectRows("A sees only own usage counters", "select * from public.usage_counters", [], 1);
  await expectValue(
    "A's usage row is A's, not B's",
    "select generations from public.usage_counters",
    [],
    7
  );

  await mustFail(
    "A cannot INSERT a practical owned by B (WITH CHECK)",
    `insert into public.saved_practicals (user_id, lab_type, title, generated_result)
     values ($1, 'programming', 'planted', '{}')`,
    [USER_B]
  );
  // Rejected outright by WITH CHECK rather than silently affecting 0 rows —
  // the stronger of the two acceptable outcomes.
  await mustFail(
    "[1mA cannot reassign own practical to B[0m",
    "update public.saved_practicals set user_id=$1 where user_id=$2",
    [USER_B, USER_A]
  );

  await asAnon();
  // anon is denied at the GRANT layer, before RLS is even consulted: the
  // migrations revoke all privileges from anon and grant only to
  // authenticated. That is stricter than an empty result set — anon cannot
  // address the table at all.
  await mustFail("anon cannot address profiles at all", "select * from public.profiles");
  await mustFail(
    "anon cannot address saved_practicals at all",
    "select * from public.saved_practicals"
  );

  // ── 7. Quota enforcement ──────────────────────────────────────────────
  section("7. Quota / usage_counters enforcement");
  await asUser(USER_A);
  await mustFail(
    "[1muser CANNOT update own usage counters[0m",
    "update public.usage_counters set generations=0 where user_id=$1",
    [USER_A]
  );
  await mustFail(
    "user CANNOT insert a usage row",
    "insert into public.usage_counters (user_id, generations) values ($1, 0)",
    [USER_A]
  );
  await mustFail(
    "user CANNOT delete a usage row",
    "delete from public.usage_counters where user_id=$1",
    [USER_A]
  );
  await mustFail(
    "user CANNOT call increment_usage (execute revoked)",
    "select public.increment_usage($1, 1)",
    [USER_A]
  );
  await mustFail(
    "authenticated users cannot consume generation allowance directly",
    "select public.consume_generation_usage($1, false, 12)",
    [USER_A]
  );
  await asAnon();
  await mustFail(
    "anonymous users cannot consume account generation allowance",
    "select public.consume_generation_usage($1, false, 12)",
    [USER_A]
  );

  await asServiceRole();
  await mustSucceed(
    "service_role CAN call increment_usage",
    "select public.increment_usage($1, 5)",
    [USER_A]
  );
  await asUser(USER_A);
  await expectValue(
    "increment is atomic and additive",
    "select generations from public.usage_counters where user_id=$1 and usage_date=(now() at time zone 'utc')::date",
    [USER_A],
    12
  );
  await asServiceRole();
  await mustFail(
    "increment_usage rejects negative deltas",
    "select public.increment_usage($1, -100)",
    [USER_A]
  );
  await expectValue(
    "generation cannot exceed a cap reached by existing usage",
    "select public.consume_generation_usage($1, false, 12)",
    [USER_A], false
  );
  await expectValue(
    "generation consumes one remaining unit",
    "select public.consume_generation_usage($1, false, 13)",
    [USER_A], true
  );
  await expectValue(
    "a second completion cannot consume the same last unit",
    "select public.consume_generation_usage($1, false, 13)",
    [USER_A], false
  );
  await expectValue(
    "Code Studio has a separate allowance",
    "select public.consume_generation_usage($1, true, 100)",
    [USER_A], true
  );
  await expectValue(
    "uncapped accounts retain usage history",
    "select public.consume_generation_usage($1, false, null)",
    [USER_A], true
  );
  await asOwner();
  await exec(`insert into public.usage_counters (user_id, usage_date, generations)
    values ('${USER_B}', (date_trunc('month', now() at time zone 'utc') - interval '1 day')::date, 1000)`);
  await asUser(USER_B);
  await mustFail("account cannot consume the monthly allowance directly",
    "select public.consume_monthly_practical_generation($1, 4)", [USER_B]);
  await asServiceRole();
  await expectValue("monthly allowance ignores usage from the previous UTC month",
    "select public.consume_monthly_practical_generation($1, 4)", [USER_B], true);
  await expectValue("monthly allowance preserves usage already recorded this UTC month",
    "select public.consume_monthly_practical_generation($1, 4)", [USER_B], false);

  // ── 8. Audit log ──────────────────────────────────────────────────────
  section("8. Audit log (append-only)");
  await asServiceRole();
  await mustSucceed(
    "service_role can record an audit event",
    "select public.record_audit_event('login', $1, 'a@labdraft.in', '203.0.113.9', 'UA', null, '{}'::jsonb)",
    [USER_A]
  );
  await mustSucceed(
    "failed login recorded with NULL user_id",
    "select public.record_audit_event('login_failed', null, 'unknown@x.com', '203.0.113.9', 'UA', null, '{}'::jsonb)",
    []
  );
  await mustFail(
    "[1mservice_role CANNOT update an audit row[0m",
    "update public.audit_logs set event='logout' where event='login'"
  );
  await mustFail(
    "[1mservice_role CANNOT delete an audit row[0m",
    "delete from public.audit_logs where event='login'"
  );

  await asUser(USER_A);
  await mustFail(
    "user CANNOT forge an audit entry",
    "insert into public.audit_logs (event, user_id) values ('login', $1)",
    [USER_A]
  );
  await mustFail(
    "user CANNOT call record_audit_event",
    "select public.record_audit_event('login', $1, null, null, null, null, '{}'::jsonb)",
    [USER_A]
  );
  await expectRows("user CAN read own audit trail", "select * from public.audit_logs", [], 1);

  // ── 9. Soft delete (migration 009) ────────────────────────────────────
  section("9. Soft delete");
  await asUser(USER_A);
  await mustFail(
    "[1muser CANNOT hard-delete a practical (009 withdrew DELETE)[0m",
    "delete from public.saved_practicals where user_id=$1",
    [USER_A]
  );
  await mustSucceed(
    "user CAN soft-delete via deleted_at",
    "update public.saved_practicals set deleted_at=now() where user_id=$1",
    [USER_A]
  );
  await asServiceRole();
  await mustSucceed(
    "service_role CAN hard-delete (purge path)",
    "delete from public.saved_practicals where user_id=$1 and deleted_at is not null",
    [USER_A]
  );

  // ── 10. Storage ───────────────────────────────────────────────────────
  section("10. Storage");
  await asOwner();
  await expectValue(
    "3 buckets created",
    "select count(*) from storage.buckets where id in ('avatars','exports','attachments')",
    [],
    3
  );
  await expectValue(
    "[1mno bucket is public[0m",
    "select count(*) from storage.buckets where public = true",
    [],
    0
  );
  await expectValue(
    "mime types constrained on every bucket",
    "select count(*) from storage.buckets where allowed_mime_types is null",
    [],
    0
  );

  await asUser(USER_A);
  await mustSucceed(
    "A can upload into own prefix",
    `insert into storage.objects (bucket_id, name) values ('avatars', $1)`,
    [`${USER_A}/avatar.png`]
  );
  await mustFail(
    "[1mA CANNOT upload into B's prefix[0m",
    `insert into storage.objects (bucket_id, name) values ('avatars', $1)`,
    [`${USER_B}/avatar.png`]
  );
  await mustFail(
    "A CANNOT write to exports (server-generated only)",
    `insert into storage.objects (bucket_id, name) values ('exports', $1)`,
    [`${USER_A}/manual.pdf`]
  );

  await asOwner();
  await exec(
    `insert into storage.objects (bucket_id, name) values ('avatars', '${USER_B}/secret.png')`
  );
  await asUser(USER_A);
  await expectRows(
    "[1mA cannot see B's storage objects[0m",
    "select * from storage.objects where bucket_id='avatars'",
    [],
    1
  );

  // ── 11. Versioning ────────────────────────────────────────────────────
  section("11. Versioning (migration 011)");
  await asOwner();
  const original = (
    await query(
      `insert into public.saved_practicals (user_id, lab_type, title, subject, language, generated_result)
       values ($1,'programming','Bubble Sort','Data Structures','Python','{"aim":"v1"}')
       returning id`,
      [USER_A]
    )
  ).rows[0].id;

  await asUser(USER_A);
  await mustSucceed(
    "create_practical_version appends v2",
    "select public.create_practical_version($1, 'Bubble Sort (edited)')",
    [original]
  );
  await expectValue(
    "[1mv1 content NOT overwritten[0m",
    "select generated_result->>'aim' from public.saved_practicals where id=$1",
    [original],
    "v1"
  );
  await expectValue(
    "lineage now has 2 rows",
    "select count(*) from public.saved_practicals where coalesce(parent_practical_id,id)=$1",
    [original],
    2
  );
  await expectValue(
    "unsupplied fields carry forward",
    `select subject from public.saved_practicals
     where coalesce(parent_practical_id,id)=$1 and version_number=2`,
    [original],
    "Data Structures"
  );
  await expectValue(
    "latest_practicals shows only newest version",
    "select title from public.latest_practicals where lineage_id=$1",
    [original],
    "Bubble Sort (edited)"
  );
  await expectValue(
    "view returns ONE row per lineage",
    "select count(*) from public.latest_practicals where lineage_id=$1",
    [original],
    1
  );

  await asOwner();
  await mustFail(
    "[1mduplicate version number rejected (race-proof)[0m",
    `insert into public.saved_practicals (user_id, lab_type, title, generated_result, parent_practical_id, version_number)
     values ($1,'programming','dup','{}',$2,2)`,
    [USER_A, original]
  );

  await asUser(USER_B);
  await mustFail(
    "[1mB cannot version A's practical[0m",
    "select public.create_practical_version($1, 'hijacked')",
    [original]
  );
  await expectValue(
    "B cannot see A's lineage through the view",
    "select count(*) from public.latest_practicals where lineage_id=$1",
    [original],
    0
  );

  // ── 12. Soft delete / restore round trip ──────────────────────────────
  section("12. Soft delete + restore");
  await asUser(USER_A);
  await mustSucceed(
    "soft delete across the lineage",
    "update public.saved_practicals set deleted_at=now() where coalesce(parent_practical_id,id)=$1",
    [original]
  );
  await expectValue(
    "hidden from the live library",
    "select count(*) from public.latest_practicals where lineage_id=$1 and deleted_at is null",
    [original],
    0
  );
  await expectValue(
    "still visible in the trash view",
    "select count(*) from public.latest_practicals where lineage_id=$1 and deleted_at is not null",
    [original],
    1
  );
  await mustSucceed(
    "restore clears deleted_at",
    "update public.saved_practicals set deleted_at=null where coalesce(parent_practical_id,id)=$1",
    [original]
  );
  await expectValue(
    "back in the live library",
    "select count(*) from public.latest_practicals where lineage_id=$1 and deleted_at is null",
    [original],
    1
  );

  // ── 13. Search / filter / pagination ──────────────────────────────────
  section("13. Search, filters, pagination");
  await asOwner();
  await exec(`
    insert into public.saved_practicals (user_id, lab_type, title, subject, language, generated_result) values
      ('${USER_A}','programming','Linked List Traversal','Data Structures','Python','{}'),
      ('${USER_A}','programming','Binary Search Tree','Data Structures','Java','{}'),
      ('${USER_A}','general','Titration Experiment','Chemistry',null,'{}'),
      ('${USER_A}','code_studio','Regex Playground','Tools','JavaScript','{}');
  `);

  await asUser(USER_A);
  await expectValue(
    "prefix search 'bin:*' finds Binary Search Tree",
    "select count(*) from public.latest_practicals where search_vector @@ to_tsquery('simple','bin:*') and deleted_at is null",
    [],
    1
  );
  await expectValue(
    "search matches subject as well as title",
    "select count(*) from public.latest_practicals where search_vector @@ to_tsquery('simple','structures:*') and deleted_at is null",
    [],
    3
  );
  await expectValue(
    "search matches language",
    "select count(*) from public.latest_practicals where search_vector @@ to_tsquery('simple','javascript:*') and deleted_at is null",
    [],
    1
  );
  await expectValue(
    "lab_type filter",
    "select count(*) from public.latest_practicals where lab_type='general' and deleted_at is null",
    [],
    1
  );
  await expectValue(
    "language filter",
    "select count(*) from public.latest_practicals where language='Python' and deleted_at is null",
    [],
    2
  );
  await expectValue(
    "subject filter",
    "select count(*) from public.latest_practicals where subject='Data Structures' and deleted_at is null",
    [],
    3
  );
  await expectValue(
    "pagination page 1 of 2 per page",
    "select count(*) from (select * from public.latest_practicals where deleted_at is null order by created_at desc limit 2 offset 0) p",
    [],
    2
  );
  await expectValue(
    "pagination does not overlap page 2",
    // Each branch is parenthesised: LIMIT/OFFSET bind to the whole set
    // operation otherwise, which is a syntax error here.
    `select count(*) from (
       (select id from public.latest_practicals where deleted_at is null order by created_at desc limit 2 offset 0)
       intersect
       (select id from public.latest_practicals where deleted_at is null order by created_at desc limit 2 offset 2)
     ) x`,
    [],
    0
  );

  await expectValue(
    "visibility filter (all default to private)",
    "select count(*) from public.latest_practicals where visibility='private' and deleted_at is null",
    [],
    5
  );
  await expectValue(
    "name (A-Z) sort returns Binary Search Tree first",
    "select title from public.latest_practicals where deleted_at is null order by title asc limit 1",
    [],
    "Binary Search Tree"
  );
  await expectValue(
    "last_opened sort puts never-opened rows last",
    `select count(*) from (
       select last_opened_at from public.latest_practicals
       where deleted_at is null order by last_opened_at desc nulls last limit 1
     ) p where last_opened_at is null`,
    [],
    1
  );

  await asUser(USER_B);
  await expectValue(
    "[1mB's search returns none of A's practicals[0m",
    "select count(*) from public.latest_practicals where search_vector @@ to_tsquery('simple','structures:*')",
    [],
    0
  );

  // ── 14. Revision restore (migration 012) ──────────────────────────────
  section("14. Revision restore");
  await asUser(USER_A);
  // Lineage `original` currently has v1 ("v1" aim) and v2 (edited title).
  await mustSucceed(
    "restore_practical_version appends v3 from v1",
    "select public.restore_practical_version($1, null)",
    [original]
  );
  await expectValue(
    "[1mnew revision created, history not truncated[0m",
    "select count(*) from public.saved_practicals where coalesce(parent_practical_id,id)=$1",
    [original],
    3
  );
  await expectValue(
    "v3 carries v1's content",
    `select generated_result->>'aim' from public.saved_practicals
     where coalesce(parent_practical_id,id)=$1 and version_number=3`,
    [original],
    "v1"
  );
  await expectValue(
    "v3 carries v1's title",
    `select title from public.saved_practicals
     where coalesce(parent_practical_id,id)=$1 and version_number=3`,
    [original],
    "Bubble Sort"
  );
  await expectValue(
    "change_summary auto-labelled",
    `select change_summary from public.saved_practicals
     where coalesce(parent_practical_id,id)=$1 and version_number=3`,
    [original],
    "Restored from version 1"
  );
  await expectValue(
    "[1mv2 left completely untouched[0m",
    `select title from public.saved_practicals
     where coalesce(parent_practical_id,id)=$1 and version_number=2`,
    [original],
    "Bubble Sort (edited)"
  );
  await expectValue(
    "view now surfaces v3 as current",
    "select version_number from public.latest_practicals where lineage_id=$1",
    [original],
    3
  );

  await asUser(USER_B);
  await mustFail(
    "[1mB cannot restore a revision of A's practical[0m",
    "select public.restore_practical_version($1, null)",
    [original]
  );

  // ── 15. Subject catalog (migrations 014-015) ──────────────────────────
  section("15. Subject catalog");
  await asOwner();
  await expectValue(
    "18 branches seeded",
    "select count(*) from public.subject_branches",
    [],
    18
  );
  await expectValue(
    "278 global subjects seeded",
    "select count(*) from public.subjects where user_id is null",
    [],
    278
  );
  await expectValue(
    "no seeded row belongs to a user",
    "select count(*) from public.subjects where user_id is not null",
    [],
    0
  );
  await expectValue(
    "every subject's branch agrees on lab_type",
    `select count(*) from public.subjects s
       join public.subject_branches b on b.id = s.branch_id
      where b.lab_type <> s.lab_type`,
    [],
    0
  );

  // The composite FK is the thing that makes a General subject under an
  // Engineering branch unrepresentable rather than merely absent. Prove it,
  // because a plain single-column FK would silently allow this.
  await mustFail(
    "cannot file a general subject under an engineering branch",
    `insert into public.subjects (user_id, lab_type, branch_id, name)
     values (null, 'general', 'computer-science', 'Impossible Subject')`
  );

  // ── Anonymous read ──
  // The generator works signed out; a picker that needs a session would make
  // the anonymous flow worse than the free-text field it replaces.
  await asAnon();
  await expectValue(
    "[1manon can read the global catalog[0m",
    "select count(*) from public.subjects where lab_type='programming'",
    [],
    191
  );
  await expectValue(
    "anon can read branches",
    "select count(*) from public.subject_branches",
    [],
    18
  );
  await mustFail(
    "anon cannot add a subject",
    `insert into public.subjects (user_id, lab_type, branch_id, name)
     values (null, 'programming', 'computer-science', 'Anon Injection')`
  );

  // ── Custom subjects are private ──
  await asUser(USER_A);
  await mustSucceed(
    "A adds a private custom subject",
    `insert into public.subjects (user_id, lab_type, branch_id, name, abbreviation)
     values ($1, 'programming', 'computer-science', 'A Private Subject', 'APS')`,
    [USER_A]
  );
  await expectValue(
    "A sees global + own",
    "select count(*) from public.subjects where name='A Private Subject'",
    [],
    1
  );

  await asUser(USER_B);
  await expectValue(
    "[1mB cannot see A's custom subject[0m",
    "select count(*) from public.subjects where name='A Private Subject'",
    [],
    0
  );
  await expectValue(
    "B still sees the whole global catalog",
    "select count(*) from public.subjects where user_id is null",
    [],
    278
  );
  await mustSucceed(
    "B may reuse the same name privately",
    `insert into public.subjects (user_id, lab_type, branch_id, name)
     values ($1, 'programming', 'computer-science', 'A Private Subject')`,
    [USER_B]
  );
  await expectValue(
    "B's row is B's own, not A's",
    "select count(*) from public.subjects where name='A Private Subject'",
    [],
    1
  );

  // ── No self-promotion to global ──
  // The single most important boundary here: a user must never be able to
  // publish into everyone else's picker. Both halves are tested because
  // INSERT and UPDATE are separate policies and only one of them failing
  // would still leave the product broken.
  await mustFail(
    "[1mB cannot insert a global (user_id NULL) subject[0m",
    `insert into public.subjects (user_id, lab_type, branch_id, name)
     values (null, 'programming', 'computer-science', 'Sneaky Global')`
  );
  await mustFail(
    "[1mB cannot promote their own subject to global[0m",
    "update public.subjects set user_id = null where user_id = $1",
    [USER_B]
  );
  await mustFail(
    "B cannot reassign their subject to A",
    "update public.subjects set user_id = $1 where user_id = $2",
    [USER_A, USER_B]
  );
  // NOTE: these three are `returning`-count assertions, not mustFail, and the
  // difference matters. A WITH CHECK violation raises (see the three above),
  // but a USING clause that hides a row makes UPDATE/DELETE simply not match
  // it — the statement SUCCEEDS having touched nothing. Asserting "raises"
  // here would fail against a perfectly secure schema, and, worse, asserting
  // it the other way round would pass against a broken one. What actually
  // needs proving is that no row changed.
  await expectRows(
    "[1mB's edit of a global subject matches no rows[0m",
    "update public.subjects set name = 'Vandalised' where user_id is null returning id",
    [],
    0
  );
  await expectRows(
    "[1mB's delete of the global catalog matches no rows[0m",
    "delete from public.subjects where user_id is null returning id",
    [],
    0
  );
  await expectValue(
    "global catalog still intact after both attempts",
    "select count(*) from public.subjects where user_id is null",
    [],
    278
  );
  await mustFail(
    "B cannot write branches",
    `insert into public.subject_branches (id, lab_type, label)
     values ('fake-branch', 'programming', 'Fake')`
  );

  await asUser(USER_A);
  await expectRows(
    "[1mA's delete of B's custom subject matches no rows[0m",
    "delete from public.subjects where user_id = $1 returning id",
    [USER_B],
    0
  );
  await mustSucceed(
    "A can delete their own",
    "delete from public.subjects where user_id = $1",
    [USER_A]
  );

  await asUser(USER_B);
  await expectValue(
    "B's custom subject survived A's delete attempt",
    "select count(*) from public.subjects where user_id = $1",
    [USER_B],
    1
  );

  section("16. PDF allowances and Paddle sandbox entitlements");
  await asUser(USER_A);
  await mustFail("accounts cannot issue their own PDF receipts",
    "select public.issue_pdf_download($1, null, repeat('a', 64))", [USER_A]);
  await mustFail("accounts cannot read PDF ledger rows", "select * from public.pdf_downloads", []);
  await mustFail("accounts cannot read ad reward records", "select * from public.pdf_ad_rewards", []);
  await mustFail("accounts cannot credit themselves with ad rewards",
    "select public.credit_pdf_ad_reward($1, 'forged', now())", [USER_A]);
  await mustFail("accounts cannot apply Paddle events",
    "select public.sync_paddle_sandbox_subscription($1,'plus','active',null,null,null,null,null,null,null)", [USER_A]);

  await asServiceRole();
  const issueGuest = "select (public.issue_pdf_download(null, repeat('a', 64), $1)->>$2)::boolean";
  for (const letter of ["a", "b", "c"]) {
    await expectValue("guest consumes one unique PDF unit", issueGuest, [letter.repeat(64), "charged"], true);
  }
  await expectValue("fourth unique guest PDF is denied", issueGuest, ["d".repeat(64), "allowed"], false);
  await expectValue("guest can re-download after hitting cap", issueGuest, ["a".repeat(64), "allowed"], true);
  await expectValue("guest re-download consumes no allowance", issueGuest, ["a".repeat(64), "charged"], false);
  await expectValue("another guest on the same network can have a separate allowance",
    "select (public.issue_pdf_download(null, repeat('b', 64), repeat('a', 64))->>'charged')::boolean", [], true);
  await exec(`insert into public.pdf_downloads (subject, fingerprint, issued_at)
    values ('guest:' || repeat('a', 64), repeat('e', 64), date_trunc('week', now(), 'UTC') - interval '1 microsecond')`);
  await expectValue("PDFs issued before the Monday UTC boundary can still be re-downloaded", issueGuest,
    ["e".repeat(64), "allowed"], true);
  await exec(`insert into public.pdf_downloads (subject, fingerprint, issued_at)
    values ('guest:' || repeat('b', 64), repeat('b', 64), date_trunc('week', now(), 'UTC') - interval '1 microsecond')`);
  await expectValue("A prior week's download does not count toward this week's allowance",
    "select public.issue_pdf_download(null, repeat('b', 64), repeat('c', 64))->>'remaining'", [], "1");

  const accountIssue = "select public.issue_pdf_download($1, null, $2)->>$3";
  await expectValue("Free starts with three weekly units", accountIssue, [USER_A, "a".repeat(64), "remaining"], "2");
  await expectValue("account retry uses no extra allowance", accountIssue, [USER_A, "a".repeat(64), "charged"], "false");
  await asUser(USER_A);
  await expectValue("PDF issue updates only the PDF counter",
    "select exports_pdf::text || '/' || exports_docx::text from public.usage_counters where user_id=$1 and usage_date=(now() at time zone 'utc')::date",
    [USER_A], "1/0");
  await asServiceRole();

  const subscriptionEvent = `select public.sync_paddle_sandbox_subscription(
    $1, $2, $3::public.subscription_status, 'sub_' || repeat($4,26), 'ctm_' || repeat($4,26),
    'evt_' || repeat($5,26), $6::timestamptz, now() - interval '1 day', now() + interval '1 month', null)`;
  const startPlus = [USER_A, "plus", "active", "a", "a", "2026-12-01T00:00:00.000001Z"];
  const startPro = [USER_B, "pro", "active", "b", "b", "2026-12-01T00:00:00.000001Z"];
  await expectValue("Paddle applies Plus entitlement", subscriptionEvent, startPlus, "applied");
  await expectValue("duplicate Paddle event is ignored", subscriptionEvent, startPlus, "ignored");
  await expectValue("Paddle applies Pro entitlement", subscriptionEvent, startPro, "applied");
  await expectValue("Plus cap includes earlier Free usage this week", accountIssue, [USER_A, "b".repeat(64), "remaining"], "13");
  await expectValue("Pro starts with 50 units", accountIssue, [USER_B, "a".repeat(64), "remaining"], "49");
  await expectValue("a new Paddle account cannot take over the same subscription", subscriptionEvent,
    [USER_B, "plus", "active", "a", "c", "2026-12-02T00:00:00.000001Z"], "conflict");
  await expectValue("past-due renewal falls back to Free", subscriptionEvent,
    [USER_B, "pro", "past_due", "b", "d", "2026-12-03T00:00:00.000001Z"], "applied");
  await expectValue("out-of-order paid event cannot re-enable Pro", subscriptionEvent, startPro, "ignored");
  await expectValue("past-due plan resolved as Free", "select public.get_pdf_plan($1)", [USER_B], "free");
  await expectValue("renewed Pro plan can be restored", subscriptionEvent,
    [USER_B, "pro", "active", "b", "e", "2026-12-04T00:00:00.000001Z"], "applied");
  await expectValue("cancelled subscription rolls back to Free", subscriptionEvent,
    [USER_B, "pro", "canceled", "b", "f", "2026-12-05T00:00:00.000001Z"], "applied");
  await expectValue("cancellation preserves the right to re-download old PDFs", accountIssue, [USER_B, "a".repeat(64), "charged"], "false");
  await expectValue("Paddle applies Max when an existing subscription changes plan", subscriptionEvent,
    [USER_A, "max", "active", "a", "g", "2026-12-05T00:00:00.000001Z"], "applied");
  await expectValue("Max has 120 weekly units including prior exports", accountIssue, [USER_A, "c".repeat(64), "remaining"], "117");

  const credit = "select public.credit_pdf_ad_reward($1, $2, now())";
  await expectValue("Paid plans cannot receive Free rewards", credit, [USER_A, "provider:paid"], false);
  await expectValue("Expired reward callbacks do not carry to the next week",
    "select public.credit_pdf_ad_reward($1, 'provider:expired', date_trunc('week', now(), 'UTC') - interval '1 microsecond')",
    [USER_B], false);
  for (const letter of ["b", "c"]) {
    await expectValue("Free PDF fits the base allowance", accountIssue, [USER_B, letter.repeat(64), "charged"], "true");
  }
  await expectValue("Fourth Free export requires an earned reward", accountIssue, [USER_B, "d".repeat(64), "allowed"], "false");
  await expectValue("First verified ad grants one downloadable unit", credit, [USER_B, "provider:first"], true);
  await expectValue("Repeating the same provider event grants nothing", credit, [USER_B, "provider:first"], false);
  await expectValue("First reward permits exactly one extra PDF", accountIssue, [USER_B, "d".repeat(64), "remaining"], "0");
  await expectValue("Fifth Free export requires a second verified ad", accountIssue, [USER_B, "e".repeat(64), "allowed"], "false");
  await expectValue("Second verified ad grants one downloadable unit", credit, [USER_B, "provider:second"], true);
  await expectValue("Second reward permits one more PDF", accountIssue, [USER_B, "e".repeat(64), "remaining"], "0");
  await expectValue("Third ad cannot raise the weekly cap", credit, [USER_B, "provider:third"], false);
  await expectValue("Sixth Free export is denied", accountIssue, [USER_B, "f".repeat(64), "allowed"], "false");

  await exec(`insert into public.pdf_downloads (subject, user_id, fingerprint, issued_at)
    values ('user:' || '${USER_B}', '${USER_B}', repeat('f', 64), date_trunc('week', now(), 'UTC') - interval '1 microsecond')`);
  await expectValue("An unchanged PDF from a previous week remains free", accountIssue, [USER_B, "f".repeat(64), "charged"], "false");
  await asUser(USER_B);
  await expectValue("an account cannot read another user's paid entitlement through the plan lookup",
    "select public.get_pdf_plan($1)", [USER_A], "free");

  const liveEvent = subscriptionEvent.replace("sync_paddle_sandbox_subscription", "sync_paddle_live_subscription");
  const livePlan = "select public.get_pdf_plan($1, 'paddle_live')";
  const liveIssue = "select public.issue_pdf_download($1, null, $2, 'paddle_live')->>$3";
  const startLive = [USER_B, "plus", "active", "b", "h", "2026-12-06T00:00:00.000001Z"];
  await mustFail("an account cannot apply a live billing event", liveEvent, startLive);
  await mustFail("an account cannot issue a live PDF directly", liveIssue, [USER_B, "a".repeat(64), "plan"]);
  await asServiceRole();
  await expectValue("Sandbox Max does not grant a live paid entitlement", livePlan, [USER_A], "free");
  await expectValue("Live Plus activates independently of canceled Sandbox history", liveEvent, startLive, "applied");
  await expectValue("Live price updates the account plan", livePlan, [USER_B], "plus");
  await expectValue("Live Plus does not grant a Sandbox paid entitlement", "select public.get_pdf_plan($1)", [USER_B], "free");
  await expectValue("Live Plus PDF issuance counts existing weekly usage", liveIssue, [USER_B, "0".repeat(64), "remaining"], "9");
  await asUser(USER_A);
  await expectValue("an account cannot read another user's live paid entitlement", livePlan, [USER_B], "free");
  await asServiceRole();
  await expectValue("Live cancellation revokes the paid entitlement", liveEvent,
    [USER_B, "plus", "canceled", "b", "i", "2026-12-07T00:00:00.000001Z"], "applied");
  await expectValue("Old live notification cannot restore canceled Plus", liveEvent, startLive, "ignored");
  await expectValue("Canceled live plan resolves as Free", livePlan, [USER_B], "free");
  await expectValue("Live cancellation preserves free re-downloads", liveIssue, [USER_B, "0".repeat(64), "charged"], "false");

  const saveCheckout = `insert into public.live_paddle_checkouts (user_id, plan, transaction_id)
    values ($1, $2, 'txn_' || repeat($3, 26)) on conflict (user_id) do nothing returning plan`;
  await expectValue("First checkout claims the account's published transaction", saveCheckout, [USER_B, "plus", "a"], "plus");
  await expectRows("A duplicate publish returns no transaction", saveCheckout, [USER_B, "max", "b"], 0);
  await expectValue("A duplicate checkout cannot replace the account's selected transaction",
    "select plan from public.live_paddle_checkouts where user_id=$1", [USER_B], "plus");
  await expectValue("Another account can publish its own checkout", saveCheckout, [USER_A, "max", "b"], "max");
  await asUser(USER_B);
  await mustFail("Accounts cannot read unpublished billing storage",
    "select transaction_id from public.live_paddle_checkouts where user_id=$1", [USER_B]);
  await mustFail("Accounts cannot replace their published checkout transaction",
    "delete from public.live_paddle_checkouts where user_id=$1", [USER_B]);

  section("17. Rollback verification");
  await asOwner();
  const rollbacks = readdirSync(ROLLBACK_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .reverse();

  for (const file of rollbacks) {
    try {
      await exec(readFileSync(join(ROLLBACK_DIR, file), "utf8"));
      ok(`rollback ${file}`);
    } catch (err) {
      bad(`rollback ${file}`, err.message.split("\n")[0]);
    }
  }

  await expectValue(
    "all public tables dropped",
    `select count(*) from information_schema.tables where table_schema='public'
     and table_name in ('profiles','user_settings','usage_counters','saved_practicals','subscriptions','audit_logs')`,
    [],
    0
  );
  await expectValue(
    "all custom types dropped",
    `select count(*) from pg_type t join pg_namespace n on n.oid=t.typnamespace
     where n.nspname='public' and t.typname in
     ('user_role','lab_type','subscription_status','audit_event','practical_visibility')`,
    [],
    0
  );
  await expectValue(
    "storage policies dropped",
    `select count(*) from pg_policies where schemaname='storage'`,
    [],
    0
  );
  await expectValue(
    "buckets deliberately PRESERVED (non-destructive rollback)",
    "select count(*) from storage.buckets",
    [],
    3
  );

  finish();
}

function finish() {
  console.log(`\n${"─".repeat(70)}`);
  if (failed === 0) {
    console.log(`[32m[1mALL ${passed} CHECKS PASSED[0m`);
  } else {
    console.log(`[31m[1m${failed} FAILED[0m, ${passed} passed\n`);
    for (const f of failures) console.log(`  [31m•[0m ${f}`);
  }
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error("\nHarness error:", err);
  process.exit(1);
});
