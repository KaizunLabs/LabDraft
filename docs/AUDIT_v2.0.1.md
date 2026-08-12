# LabDraft v2.0.1 — Independent Audit

**Date:** 2026-08-12
**Auditor:** read-only audit against source + `git log` (no document was treated as ground truth)
**Baseline:** `v2.0.0` tag = `f6fcee0` (2026-08-08)
**HEAD:** `c40a56e` (2026-08-10) — "feat: ship v2.0.1 revised sprint"
**Working tree:** dirty — 21 tracked files modified but **uncommitted**, plus untracked scratch files.

> **Read this first — committed vs. working tree.** The most important finding of this audit is that
> *most* of the v2.0.1 reference-PDF feature does **not exist in any commit**. It lives only in the
> uncommitted working tree. "What shipped" (what is on `main` / could be deployed) is a small stub;
> the functional wiring is local, unsaved work. Every claim below is labelled **[committed]** or
> **[working tree only]** because the two disagree sharply. Production (labdraft.in) can only ever run
> committed code.

---

## PART 1 — What actually shipped

### Commits since `v2.0.0` (grouped)

Only **4 commits** exist between the `v2.0.0` tag and HEAD:

| Commit | Date | Area | Summary |
|---|---|---|---|
| `7632783` | 2026-08-08 | Auth | redirect to `/dashboard` after sign-in/callback when `next` is absent |
| `8f7769f` | 2026-08-08 | Shell/Docs | re-author v2.0.0 changelog; restructure sidebar into bottom-anchored nav |
| `532ee55` | 2026-08-10 | Auth/Policy | update v2.0.1 auth "Coming Soon" + Terms/Privacy provider wording |
| `c40a56e` | 2026-08-10 | Feature | "ship v2.0.1 revised sprint" — reference-PDF route/lib, `terminalOs` default → mac, About team section, misc |

`git diff v2.0.0..HEAD` touches 34 files. Note two junk files were committed in this range:
`tatus` (a stray `git diff` redirected into a mis-typed filename, 164 lines) and `docs/report.md`
(124 lines) — see PART 3d.

**Separately, the working tree has 21 uncommitted modified files** (`git diff HEAD --stat`), including
`lib/ai-types.ts`, `lib/api-security.ts`, `lib/reference-profile.ts`, all three practical forms, all
three hooks, both generate routes, and `middleware.ts`. This is where the real reference wiring is.

### Claimed features — verified against source

| Claimed item | Committed (`HEAD`) | Working tree | Verdict |
|---|---|---|---|
| `lib/reference-profile.ts` with `isReferenceProfile()` | Type + `DEFAULT_REFERENCE_PROFILE` only — **no** `isReferenceProfile`, **no** `buildReferenceProfilePromptHint` | Both functions present | **Partial (committed) / Present (working tree)** |
| `buildReferenceProfilePromptHint()` | **Absent** in HEAD | Present, and consumed by both generate routes | **Working tree only** |
| `resolveEffectiveTerminalOs()` + resolution order | **Absent** in HEAD (`git show HEAD:lib/ai-types.ts`) | Present | **Working tree only** |
| Reference PDF on **Engineering Single** | Field present, but profile is **never sent to generation** — only sets `terminalOs` | Same — still not sent (see below) | **Partial / broken wiring** |
| Reference PDF on **Engineering Bulk** | **Absent** (no `ReferencePdfField` in HEAD Bulk form) | Present **and** correctly sent to `/api/generate` | **Working tree only, functional** |
| Reference PDF on **General Single** | **Absent** in HEAD | Present **and** correctly sent to `/api/generate-general` | **Working tree only, functional** |
| Reference PDF on **General Bulk** | **Absent** | **Absent** — `GeneralBulkForm.tsx` never imports `ReferencePdfField` | **Absent everywhere** |
| `/api/analyze-reference` route | Present (added in `c40a56e`) | Present | **Exists** (but crashes in prod — PART 2) |
| Terminal Style (macOS/Windows) UI on Eng Single & Bulk | Present via `EnvironmentField` | Present | **Exists (conditional)** |

**Resolution order of `resolveEffectiveTerminalOs()`** (working tree, `lib/ai-types.ts:166`):
1. explicit `userTerminalOs`, then 2. `referenceProfile.visuals.terminalOs`, then 3. `DEFAULT_TERMINAL_OS` (`"mac"`). Matches the handoff's stated order.

**Terminal Style UI is conditional** (`components/EnvironmentField.tsx:56`): the macOS/Windows toggle
renders only when the *effective* environment resolves to a terminal (`linux`/`kali`). For an IDE
practical it is hidden by design, not permanently shown.

### The Engineering-Single wiring defect (concrete)

`useSinglePracticalForm` exposes `handleGenerate(e?, referenceProfile?)` — the profile is an **optional
2nd argument** (`hooks/useSinglePracticalForm.ts:160`, sent at line 190). But the Single form wires the
button as `onClick={handleGenerate}` (`components/PracticalSingleForm.tsx:333`), which passes the click
**event** as the first arg and **nothing** as the profile. The form also keeps its *own* local
`referenceProfile` state (`PracticalSingleForm.tsx:99`) that is used only to call `setTerminalOs`
(line 327). Net effect: **uploading a reference PDF on Engineering Single changes only the terminal
skin; the institution name / sections / tone never reach the prompt.** Bulk (`useBulkPracticalGeneration.ts:308`)
and General (`useGeneralPracticalForm.ts:100`) do send it correctly.

### Is the profile consumed when it *is* sent?

Yes (working tree): `app/api/generate/route.ts:340` and `app/api/generate-general/route.ts:126` call
`buildReferenceProfilePromptHint()` and append the hint to the prompt. In committed HEAD neither route
references it (count = 0), and committed `lib/api-security.ts` does **not** validate `referenceProfile`
at all — so in committed code the field would be silently dropped even if a client sent it.

---

## PART 2 — The blocking bug (root cause)

**Symptom:** browser upload fails with `Unexpected token '<', "<!DOCTYPE "... is not valid JSON`
(i.e. the endpoint returned an HTML page, and the client did `res.json()` on it).

### Root cause (confirmed with production evidence)

**`pdf-parse` (v2.4.5, which pulls in `pdfjs-dist@5.4.296`) throws at *module-initialization* time in
the Vercel serverless runtime, crashing the entire route module before any handler executes. Next.js
then serves its platform HTML 500 page, which the client tries to parse as JSON.**

This is *not* the route throwing inside its `try/catch` (that path returns a clean JSON 422, `route.ts:75-81`).
The crash is at `import`, one layer above the handler.

**Differential probe of production (read-only GET requests to labdraft.in):**

| Endpoint | Imports `pdf-parse`? | GET status on labdraft.in |
|---|---|---|
| `/api/generate` | No | **405 Method Not Allowed** (healthy — method routing works) |
| `/api/analyze-reference` | Yes (→ `reference-analyzer` → `file-extractor` → `pdf-parse`) | **500 Internal Server Error** |
| `/api/parse-file` | Yes (→ `file-extractor` → `pdf-parse`) | **500 Internal Server Error** |

A bodyless GET to a POST-only route should return **405**. `/api/generate` does exactly that. Both
routes whose import graph contains `pdf-parse` return **500 on the same bodyless GET** — meaning the
module fails to load at all, independent of request method, body, or file size. Import graph confirmed:
`file-extractor.ts:1` = `import { PDFParse } from "pdf-parse"`; `reference-analyzer.ts:1` imports
`file-extractor`; `generate/route.ts` imports neither.

### Answers to the specific questions asked

- **Does the route file exist where the client calls, and does the URL match?** Yes. Route:
  `app/api/analyze-reference/route.ts`; client fetch: `/api/analyze-reference`
  (`ReferencePdfField.tsx:26`). No path mismatch. (Route added in `c40a56e`, so it *is* deployed —
  a stale-deployment 404 is ruled out by the 500, not 404, response.)
- **Does pdf-parse fail at import?** Yes — but not the classic v1 "reads a test fixture from disk" bug.
  This is **v2.x** (`PDFParse` class, `pdf-parse@2.4.5`) built on `pdfjs-dist@5.4.296`, which requires
  very modern runtime APIs. `next.config.mjs` even externalizes it
  (`serverComponentsExternalPackages: ["pdf-parse"]`) with a comment that its module init breaks under
  webpack RSC bundling — so it loads raw from `node_modules` in the serverless runtime, which is where
  it dies. **Locally it does not crash:** on this machine (Node v24) `import("pdf-parse")` succeeds and
  `getText()` runs (it only fails structurally on a non-PDF). The divergence is the Node/runtime
  version on Vercel vs. local.
- **Is the request rejected before reaching the route (body cap / middleware / 413)?**
  - *Middleware:* No. `middleware.ts:50` matcher explicitly excludes `/api`.
  - *Vercel 4.5 MB body cap vs. the app's 10 MB limit:* This is a **real, separate latent bug**
    (`MAX_PDF_BYTES = 10 MB` in both `route.ts:13` and `reference-analyzer.ts:8`; Vercel serverless
    request bodies cap at ~4.5 MB → a 4.5–10 MB PDF would get a platform **413 HTML** page). But it is
    **not the primary cause**, because the endpoint 500s even on a GET with no body at all.
- **Actual status code / Content-Type / body:** GET → **HTTP 500** (platform HTML error page). The POST
  path never reaches user code, so none of the route's own JSON responses are emitted.
- **Local vs. production:** **Only production.** Locally the module imports and parses fine; on
  labdraft.in the module fails to initialize.

### Collateral damage

`/api/parse-file` is the **bulk document-upload parser** used by Engineering Bulk's "upload a syllabus
file" input method (`useBulkPracticalGeneration.ts:657`). It shares the same crash. So the bulk file-upload
ingestion path is **also down in production**, independently of the reference feature.

### Note on the working-tree "fix"

`components/ReferencePdfField.tsx` has an **uncommitted** change adding a `content-type` guard
(`git diff HEAD` shows it): instead of the raw JSON parse error, it now throws
`Unexpected server response (500): <!DOCTYPE ...`. This only relabels the symptom — the server still
returns HTML because the module still crashes. (Consistent with the brief's instruction not to "catch
the parse error.")

---

## PART 3 — Contradictions to resolve

### a) AUTH — changelog says shipped; UI says "Coming Soon"

**What the changelog/release-notes say:**
- `docs/CHANGELOG.md` (v2.0.0 "Added") lists Supabase Auth, `/dashboard`, `/dashboard/practicals`
  library, favourites, and the "v1 Practicals REST API (8 routes)" as **shipped**, with no "Coming Soon".
- `lib/release-notes.ts` `RELEASES` (v2.0.0) is softer: it *does* hedge — "public availability remains
  in active development (Coming Soon)" (line 49) — but still announces the dashboard/library/favourites
  and v1 API as delivered. It also names the library route **`/library`** (line 50), which **does not
  exist** (there is no `app/library`; the real route is `/dashboard/practicals`).

**What the UI currently shows (signed-out):**
- Header sign-in (`components/shell/HeaderAuthLink.tsx:34-47`): a **disabled** `<span>` reading
  "Sign in" + a "Soon" badge, `cursor-not-allowed`, `title="Sign in — Coming Soon"`. Not a link.
- Sidebar auth block (`components/shell/SidebarNav.tsx:76-96`): same disabled "Sign in / Soon" treatment,
  `title="Accounts & Cloud Library — Coming Soon"`.

**Do Dashboard/Library/Favourites still render when signed out, and where do they lead?**
- **Yes — they render unconditionally.** `SidebarNav` maps over `WORK_ITEMS`
  (`SidebarNav.tsx:189`) with **no auth filter**. So a signed-out user sees **Dashboard, Library,
  Favourites** under "YOUR WORK" and can click them:
  - `/dashboard` → `getViewer()`; if no `userId`, `redirect("/auth/login?next=%2Fdashboard")`
    (`app/dashboard/page.tsx:84-87`).
  - `/dashboard/practicals` → `redirect("/auth/login?next=%2Fdashboard%2Fpracticals")`
    (`app/dashboard/practicals/page.tsx:60`).
  - Favourites → same `/dashboard/practicals?favorites=true` → same redirect.

**Dead-end / contradiction:** the sign-in *entry points* are disabled as "Coming Soon", yet
`/auth/login` still renders a **fully functional** sign-in form — Google, GitHub, email+password, and
magic link are all wired to Supabase (`components/auth/AuthForm.tsx:65-151`). The login page shows a
"[COMING SOON] Accounts & Cloud Sync" banner **above a working form** (`app/auth/login/page.tsx:47-59`).
So a signed-out user who clicks the still-visible Dashboard/Library/Favourites links is bounced to a
page that both says "coming soon" **and** lets them actually sign in. If they do sign in, `AuthForm`'s
own comment notes "signing in currently changes nothing about what the app allows" (line 28).

**Are `/dashboard` and `/api/v1/**` still reachable?**
- `/dashboard/**`: reachable as URLs but gated — signed-out visitors are redirected to `/auth/login`.
- `/api/v1/**`: reachable but **protected** — each route calls `guard(req, { …, requireAuth: true })`
  and returns a 401 via `guardResponse` when signed out (`app/api/v1/practicals/route.ts:29-30`), with
  Supabase RLS underneath. No data leak.

**Is the auth infrastructure intact underneath?** Yes, fully. `lib/supabase/session.ts`
(`getUser()`-based validation), `middleware.ts` session refresh, `/api/v1/practicals/**` (list, save,
`[id]` read/update/delete, `versions`, `diff`, `favorite`, `restore`, `restore-version`, `current`),
`app/dashboard/**`, and the capability matrix (`lib/auth/capabilities.ts`) are all present and wired.
Only the *entry-point affordances* are cosmetically disabled.

**Dead ends / promised-but-hidden, to flag:**
1. Sidebar shows Dashboard/Library/Favourites to signed-out users → all three funnel to a "Coming Soon"
   login wall. (Promised in nav, effectively unavailable.)
2. Header/sidebar say sign-in is "Coming Soon", but `/auth/login` is reachable and its form works —
   the gating is inconsistent (disabled affordances, live route).
3. `lib/release-notes.ts` advertises a `/library` route that does not exist.
4. Changelog announces accounts/library/favourites as shipped; UI presents them as not-yet-available.

### b) TERMINAL STYLE default — was Windows, now mac

**Confirmed changed.** `git show v2.0.0:lib/ai-types.ts` → `DEFAULT_TERMINAL_OS: TerminalOs = "windows"`.
Current (`lib/ai-types.ts:149`) → `"mac"`. Changed in **`c40a56e`** (2026-08-10), verified via
`git log -S`. The surrounding doc comment (`ai-types.ts:144`) still says *"Defaults to WINDOWS — most
students … are running one,"* and both hooks still carry stale comments claiming the default is Windows
(`useSinglePracticalForm.ts:77`, `useBulkPracticalGeneration.ts` initial state). So the **code default
is now `mac`**, contradicting the deliberate v2.0.0 decision and its own still-present comments.

### c) SCOPE — reference ingest was v2.1

**The roadmap still scopes it to v2.1.** `docs/ROADMAP.md:22` — "Sample-PDF Format Ingest (v2.1)".
`lib/release-notes.ts:156` — "Sample-PDF Ingest … (v2.1)", status `planned`. Yet the reference-PDF
ingest is exactly what v2.0.1 (`c40a56e` + working tree) builds. So v2.0.1 pulled a v2.1 item forward
without updating the roadmap.

**What v2.0.1 contains that the roadmap does not account for:**
- Reference/Sample-PDF ingest (roadmap says v2.1, still "planned").
- The roadmap's actual **v2.0.1** line item — "Signed-in Persistence for Custom Subjects (v2.0.1)"
  (`ROADMAP.md:13`, `release-notes.ts:155`) — does **not** appear to have shipped (the handoff's own
  tracker marks cloud-subject sync as paused/not-started). So the one thing the roadmap promised for
  v2.0.1 is absent, and everything v2.0.1 actually did is unlisted.
- `terminalOs` default flip to mac — unlisted.
- Auth "Coming Soon" downgrade — unlisted (and contradicts the roadmap marking
  "Authentication & Accounts" / "User Dashboard & Library" as `completed`, `release-notes.ts:149-150`).
- "Simulated Capture" figure labelling, About "Built by Kaizun Labs" section, Terms/Privacy provider
  wording — unlisted.
- `GeneralBulkForm.tsx` exists in code while the roadmap lists "General Lab Bulk Fan-out" as `planned`
  (`release-notes.ts:158`).

### d) DOCS DRIFT — false claims and undocumented behaviour

**Claims now false / misleading:**
- `docs/CHANGELOG.md` (v2.0.0 Added): presents accounts/dashboard/library/favourites/v1-API as fully
  shipped — the UI hides sign-in behind "Coming Soon". Drift.
- `lib/release-notes.ts:50`: names route **`/library`** — does not exist.
- `lib/release-notes.ts:149-150` roadmap: "Authentication & Accounts" and "User Dashboard & Library"
  marked **completed** — user-facing auth is disabled.
- `docs/ROADMAP.md:22` / `release-notes.ts:156`: reference ingest still **v2.1 / planned** — actually
  in v2.0.1.
- `docs/ROADMAP.md:13`: "Custom-subject cloud persistence (v2.0.1)" — not shipped.
- `lib/ai-types.ts:144` comment + hook comments: say Terminal default is **Windows** — code says `mac`.
- `docs/releases/v2.0.1.md` (the handoff tracker) internally contradicts the code: its **Phase 3**
  claims Engineering-Single is fully end-to-end wired ("`referenceProfile` … passed in fetch request
  body") — the code never passes it (PART 1). Its "Revised Sprint" script table claims
  `tsc` 0 errors and `build` PASSED — both currently **fail** (PART 5). Its test count (708) ≠ actual (720).
- `ARCHITECTURE.md` / `FEATURES.md` / `KNOWN_ISSUES.md`: no mention of the reference-PDF feature,
  `/api/analyze-reference`, `TerminalOs`, or the `terminalOs` default — so they under-document what the
  code now does (see below).

**Behaviour the code does that no doc mentions:**
- `/api/analyze-reference` endpoint and the whole `ReferenceProfile` pipeline.
- `terminalOs` (macOS/Windows figure skins) selection and its default.
- The auth "Coming Soon" gating layer (`HeaderAuthLink`, `SidebarNav` auth block, login banner).
- Committed junk files `tatus` and `docs/report.md`; also `docs/releases/v2.0.0-baseline.md`.
- Debug leftovers in the working tree: `middleware.ts:39` `console.log("MIDDLEWARE REACHED FOR:", …)`
  and added auth-callback console logs (`app/auth/callback/route.ts`).

---

## PART 4 — Security review of the reference-PDF path

Scope: `app/api/analyze-reference/route.ts`, `lib/reference-analyzer.ts`, `lib/file-extractor.ts`,
and how the profile flows into generation.

| Protection | Implemented? | Evidence / gap |
|---|---|---|
| PDF-only validation **by content** (magic bytes), not just extension/MIME | **No — extension only** | `route.ts:46-50` and `reference-analyzer.ts:40-43` check `filename.split(".").pop() === "pdf"`. No `%PDF` header check. The client input uses `accept="application/pdf,.pdf"` but the server never inspects bytes or the multipart content-type. A non-PDF renamed `.pdf` reaches `PDFParse`, which then throws → caught → JSON 422. So there is *implicit* validation via parser failure, but **no explicit content sniffing**. |
| Enforced size limit | **Yes, but mismatched** | 10 MB enforced twice (`route.ts:40-43` → 413; `reference-analyzer.ts:36-37` → throw). But 10 MB **exceeds Vercel's ~4.5 MB serverless request cap**, so 4.5–10 MB PDFs are rejected by the platform with an HTML 413 before the guard runs (see PART 2). |
| Bounded text extraction | **Yes** | `reference-analyzer.ts:9` `MAX_ANALYSIS_CHARS = 30000`; `sanitizeReferenceText` slices to that (line 15); returned snippet capped at 200/500 chars (`route.ts:71`, analyzer:131). `file-extractor` also has zip-bomb guards for other formats. |
| Prompt-injection sanitisation before the text enters a prompt | **Partial / weak** | `sanitizeReferenceText` (`reference-analyzer.ts:14-27`) strips control chars, neutralises a few literal patterns (`ignore/forget/override … instructions`, `system:`), and strips HTML tags. This is a shallow denylist, easily bypassed (paraphrase, spacing, unicode). Only the derived `institutionName` (from sanitised text) actually reaches the prompt via `buildReferenceProfilePromptHint`; sections/tone are drawn from fixed keyword lists, so the injectable surface is small — but the institution string is **not** wrapped in the `<user_*>` data-delimiters that other untrusted inputs get in `generate-general` (`route.ts:126` appends it as a bare bullet). |
| In-memory only, no persistence | **Yes** | `route.ts:52-53` reads into a `Buffer`; nothing is written to disk or a DB; no storage client is touched in this path. |
| No raw PDF content in logs | **Mostly** | Timing logs are labels only (`timer.done("analyze-reference:ok")`). The route returns `err.message` to the **client** on failure (`route.ts:77-79`) — this can surface internal parser messages (not PDF bytes) to the user, a minor info-leak. |
| Raw bytes never enter individual generation requests | **Yes** | Generation payloads carry only the JSON `ReferenceProfile`, never the file. `validateGenerateInput`/`validateGeneralGenerateInput` accept `referenceProfile` only via `isReferenceProfile` (working tree, `api-security.ts:488`, `:559`). The analyze step is separate from generate. (Bulk analyses once and reuses the profile object.) |

**Weaker-than-claimed:** the handoff (`docs/releases/v2.0.1.md`, Phase 0 §3) calls the security
"active and robust". In reality: (1) type validation is **extension-only**, not content-based;
(2) the 10 MB limit is **above** the platform's own body cap; (3) injection sanitisation is a
**shallow denylist**; (4) failure messages are returned to the client.

---

## PART 5 — State of the gate

Commands run on the current working tree (`npx tsc --noEmit`, `npx vitest run`, `npx next lint`,
`npx next build`):

| Gate | Result | Detail |
|---|---|---|
| `tsc --noEmit` | **FAIL (exit 2)** | **1 error**, in an **untracked scratch file**: `test-phase5.ts(77,58): error TS18048: 'hint' is possibly 'undefined'.` No error in committed/app code. |
| `vitest run` | **PASS** | **45 test files, 720 tests, 0 failures** (~18 s). |
| `next lint` | **PASS** | "No ESLint warnings or errors." |
| `next build` | **FAIL (exit 1)** | Build type-check aborts on the **same stray file**: `test-phase5.ts:77` → "Next.js build worker exited with code: 1". |

**Interpretation:** the *committed* codebase is clean (lint clean, 720 tests green, and the tsc/build
failures are caused solely by `test-phase5.ts`, an untracked file the previous tool left at repo root).
Removing that one scratch file would make `tsc` and `build` pass — but this is reported as-is per the
"don't fix" instruction. The handoff's "Revised Sprint" table claiming `tsc` **0 errors** / `build`
**PASSED** / **708** tests does **not** match the current tree (fails / fails / 720).

Untracked scratch files currently polluting the repo root (not part of any deliverable):
`test-phase5.ts`, `test-analyze-ref.cjs`, `test-upload.cjs`, `test-upload2.cjs`, `test.cjs`,
`dummy.pdf`, `huge.pdf`, `large.pdf`, `large-dummy.pdf`, `malformed.pdf`, `valid.pdf`, `test.pdf`,
`testA.docx`, `testB.docx`, `public/test-upload.html`.

---

## Summary — ranked

### BLOCKING (a shipped feature does not work)

1. **`/api/analyze-reference` returns HTTP 500 in production** — `pdf-parse@2.4.5` /
   `pdfjs-dist@5.4.296` crashes at **module import** in Vercel's runtime, before any handler runs.
   Confirmed: bodyless GET → 500 on both pdf-parse-importing routes, 405 on a non-pdf-parse route.
   This is the cause of `Unexpected token '<' … <!DOCTYPE`. The reference-PDF upload cannot work on
   labdraft.in for **any** file. (Do not fix per scope — this is the diagnosis.)
2. **`/api/parse-file` is down for the same reason** — Engineering Bulk's "upload a syllabus file"
   input path shares the crash.
3. **`next build` currently fails** (and `tsc`), blocking any deploy from this tree — caused by the
   untracked `test-phase5.ts`.
4. **Engineering-Single reference upload is silently inert** — the profile is never sent to
   `/api/generate`; it only changes the terminal skin (`PracticalSingleForm.tsx:333` vs.
   `useSinglePracticalForm.ts:160/190`). Even if the 500 were fixed, Single would not honour the
   reference.

### CONTRADICTIONS (product vs. its own docs)

1. **Committed code ≠ working tree.** The functional reference feature (server validation, prompt
   injection, Bulk/General fields, `resolveEffectiveTerminalOs`, `isReferenceProfile`,
   `buildReferenceProfilePromptHint`) exists **only uncommitted**. Nothing tagged/deployable contains it.
   The handoff describes it as shipped.
2. **Auth:** changelog/release-notes announce accounts/dashboard/library/favourites/v1-API as shipped;
   the UI disables sign-in as "Coming Soon" while still showing Dashboard/Library/Favourites links that
   dead-end at a "Coming Soon" login wall — which nonetheless hosts a fully working sign-in form.
3. **Terminal default:** code = `mac` (changed in `c40a56e`); the comment beside it and both hooks still
   say Windows; v2.0.0 deliberately chose Windows.
4. **Roadmap:** reference ingest still marked **v2.1 / planned**; the roadmap's actual v2.0.1 item
   (custom-subject cloud sync) did not ship.
5. **Handoff tracker** (`docs/releases/v2.0.1.md`): Phase 3 claims Single is fully wired (false);
   claims `tsc`/`build` pass and 708 tests (actual: fail/fail/720).
6. **`/library`** advertised in release-notes; route does not exist.

### NEEDS A DECISION (the specific question for each)

1. **pdf-parse in serverless:** Replace/repin the PDF text extractor (e.g. downgrade to a serverless-safe
   parser, or pin the Vercel Node runtime and add the globals `pdfjs-dist@5` needs) — **which approach?**
   *Question: what Node version does the labdraft.in deployment run, and do we switch the PDF library or
   the runtime?*
2. **Commit strategy:** The reference feature only exists uncommitted. *Do we commit the working tree
   as-is (after fixing the Single wiring + the build), or treat it as unfinished and revert?*
3. **10 MB vs. 4.5 MB body cap:** *Lower the advertised limit to ≤4.5 MB, or move analysis to a route/
   upload path not subject to the serverless body cap?*
4. **Engineering-Single wiring:** *Confirm the intended behaviour — should Single send the reference
   profile to generation (like Bulk/General), i.e. is `onClick={handleGenerate}` a bug to fix?*
5. **General Bulk:** *Is the absence of a reference field on General Bulk intentional for this release,
   or a gap to close (it's the only one of the four surfaces with no field)?*
6. **Auth messaging:** *Should Dashboard/Library/Favourites be hidden from signed-out users (they
   currently dead-end), and should `/auth/login` be truly closed or truly open? Today it is
   contradictory.* Also fix the `/library` reference and the "completed" auth roadmap entries.
7. **Terminal default:** *Is `mac` the intended v2.0.1 default (reversing v2.0.0)? If yes, update the
   comments; if no, revert to `windows`.*
8. **Repo hygiene:** *Remove the untracked scratch files and the committed junk (`tatus`,
   `docs/report.md`) — confirm before deletion.*

---

*Audit method: every finding above was checked against source files and `git log`/`git show`, plus
read-only production probes of labdraft.in (GET requests only). No source, test, doc, or config file was
modified; `tsc`/`test`/`lint`/`build` were run read-only and their temporary logs removed. This file is
the only artifact created.*
