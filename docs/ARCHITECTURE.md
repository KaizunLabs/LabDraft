# LabDraft — Architecture

Last Updated: 2026-10-16

## v2.0.7 changes

- `lib/search-index.ts` derives Engineering subject results from the bundled catalog and carries subject/language selections through defensive deep links.
- `lib/program-input.ts` classifies app-like aims and deterministic validation requires their generated code to use real language-native input. A private verification sample can drive the sandbox and is removed before the API response.
- `ProgramInputsField` exposes Auto, User input and Fixed sample behavior in single and bulk Engineering flows.
- `lib/subjects/language-suggestion.ts` keeps the small allowlist of unambiguous subject-to-language suggestions separate from the durable catalog.
- Migration 015 adds 10 global catalog rows only. It changes no table, policy, grant, function or existing row.
- `lib/auth/generation.ts` prepares signed-in capability/quota checks for Engineering, General, and Code Studio requests. After a valid result, its memoized completion awaits a bounded atomic `increment_usage` call. Internal provider retries share that completion; manual completion does not call generation APIs.
- `lib/dashboard/summary.ts` reads daily usage and sums owner-filtered daily rows in a half-open UTC month range, alongside bounded concurrent summary queries. Missing accounting configuration or failed usage reads produce unavailable statistics.
- `SavePracticalControl` snapshots a completed result and metadata with a stable UUID for explicit-save retries. `/api/v1/practicals` uses the existing authenticated RLS client and counts only a new insert. No automatic saving or new history table is introduced.
- Structured saved-result normalization admits typed renderable fields and sanitizes figure specs. The saved viewer supplies its own branding context and reuses existing result/export components.
- Shell environment and window chrome are separate. Silent output remains explicit empty text; route validation failures exclude a provider for that logical request without globally cooling an otherwise healthy provider. JSON syntax failures retain the existing health cooldown.

## Tech Stack

- **Framework:** Next.js 15 (App Router), React 19, TypeScript 5
- **Database & Auth:** Supabase (Postgres with Row Level Security, email/password authentication, JWT sessions via `@supabase/ssr` middleware)
- **Styling & UI Shell:** Vanilla CSS with token-driven design system (`app/globals.css`), retractable overlay sidebar, three-zone header, background grain texture, unified Lucide icon registry (`lib/icons.ts`)
- **AI Providers:** Groq (primary) → Gemini → OpenRouter `:free` → controlled temporary-capacity error. NVIDIA is diagnostic-only. The AI Gateway manages free-only routing, health cooldowns, concurrency slots, and structured telemetry (`lib/ai/`).
- **Exports:** `jspdf` (PDF), `docx` (DOCX), `html2canvas` (Code Studio / figure canvas capture)
- **File Parsing:** dynamically imported `unpdf` (PDF, with a 4 MB cap), `mammoth` (DOCX), `adm-zip`, `exceljs`
- **Code Execution:** Piston sandbox (optional, via `PISTON_URL`) for Code Studio and supported single-language Engineering output verification; compilation/runtime failures are distinct from stdout
- **Rate Limiting:** In-memory for development; Upstash Redis / Vercel KV REST for shared production limits. `AI_REQUIRE_DISTRIBUTED_LIMITS=true` rejects AI work when the shared store is unavailable.
- **Analytics:** `@vercel/analytics`
- **Tests:** Vitest (`npm test`, 68 files / 907 tests for v2.0.7) and 145 isolated database checks

---

## Naming & Domain Convention Note

- **Engineering Lab Manual**: The display name in the UI for what the codebase internally identifies as `programming`.
- **Cosmetic Scope**: The Postgres enum value (`'programming'`), URL query parameters (`?type=programming`), API request bodies, and internal variable names remain `programming`. This rename is strictly cosmetic to reflect student-facing terminology across engineering disciplines. Do not refactor internal identifiers.

---

## Folder Structure

```
app/                    App Router pages & API routes
  (auth)/               Authentication routes (login, signup, auth-callback)
  about/                Product tour & animated 5-step tutorial page
  api/                  Core API endpoints
    generate            Engineering Lab practical generation
    generate-general    General Lab practical generation
    code-studio         Code Studio single-file code & output generation
    parse-file          Syllabus file extraction & AI practical parsing
    parse-practicals    Pasted text AI practical parsing
    cron/supabase-health Daily protected read-only Supabase health request
    dev/metrics         Token-gated developer dashboard telemetry
    v1/practicals/      Supabase saved practicals CRUD, versioning, favourites & stats
  code-studio/          Code Studio workstation page
  dashboard/            User accounts dashboard & usage summary
  dev/                  Developer dashboard (provider health, metrics, request feed)
  feedback/ privacy/ terms/ Static legal & contact pages
  dashboard/practicals/ Saved practicals library with version history & filters
  practical/            Lab manual workstation page (Engineering & General Lab)
  layout.tsx manifest.ts robots.ts sitemap.ts middleware.ts
components/             Client & server React components
  about/                HowToUse animated walkthrough & tutorial components
  auth/                 Login & Signup forms, AuthGuard, useAuthSession
  dashboard/            User stats dashboard & Library filter controls
  generator/            GeneratorChrome, GeneratorPreview, transition animations
  shell/                Global App Shell (AppSidebar, AppHeader, HeaderAuthLink)
  subjects/             SubjectPicker typeahead component
  ui/                   DraftingDocument, StageBar, ThemeToggle, Toast, Modal
hooks/                  React hooks for generation state machines, auth, bulk queues
lib/                    Core domain logic: AI Gateway, prompts, validation, security, exports
  ai/                   AI Gateway engine (gateway, registry, health, metrics, client)
  ai/providers/         Provider adapters (groq, gemini, openrouter, nvidia)
  practicals/           Practicals database & version management helpers
  screenshots/          Screenshot specs & canvas renderers (terminal skins: Mac/Windows)
  subjects/             Subject catalog & local storage store/search indexes
  supabase/             Browser, server, and middleware Supabase client factories
public/                 Logos, favicons, branding assets
supabase/               Database migrations (14 SQL migrations) & rollback scripts
tests/                  Vitest unit & integration tests
scripts/                Provider diagnostics and reproducible DAA review fixture
```

---

## Main Components

| Area | Entry Point | Key Subcomponents |
|---|---|---|
| **App Shell** | `components/shell/AppShell.tsx` | `AppHeader`, `AppSidebar`, `HeaderAuthLink`, `PageBackground` (grain texture), `lib/icons.ts` |
| **Home Page** | `app/page.tsx` | `HomePageContent`, `HomeHero`, `TrustSection`, `StatsSection`, `TechMarquee` |
| **About Page** | `app/about/page.tsx` | `HowToUse` (animated 5-step tutorial), feature highlights |
| **Authentication** | `app/(auth)/*` | `LoginForm`, `SignupForm`, `AuthGuard`, `useAuthSession` |
| **Dashboard & Library** | `app/dashboard/page.tsx`, `app/dashboard/practicals/page.tsx` | `LibraryFilters`, practical cards, version history modal |
| **Lab Manual Generator** | `app/practical/page.tsx` | `LabTypeSelector`, `GeneratorChrome`, `GeneratorPreview`, `StageBar` |
| **Engineering Forms** | `components/PracticalSingleForm.tsx`, `components/PracticalBulkForm.tsx` | `SubjectPicker`, `EnvironmentField` (Mac/Windows terminal skin selector) |
| **General Lab Forms** | `components/GeneralPracticalForm.tsx`, `components/GeneralBulkForm.tsx` | Category & subject dropdowns, section presets |
| **Results View** | `components/ResultSections.tsx`, `components/GeneralResultSections.tsx` | `ScreenshotSlot`, syntax highlighted blocks, AI disclaimer |
| **Exports** | `components/DownloadPdfButton.tsx`, `components/DownloadDocxButton.tsx` | `lib/labManualPdf.ts`, `lib/labManualDocx.ts` (Courier-Bold monospaced code rendering) |
| **Code Studio** | `app/code-studio/page.tsx` | `VsCodeChrome`, `TechSelect`, `TechMultiSelect` |
| **Developer Dashboard** | `app/dev/page.tsx` | `GET /api/dev/metrics`, `lib/dev-auth.ts`, `lib/ai/metrics.ts` |

*Note: `PracticalStepper` was retired and replaced by `components/ui/StageBar.tsx` and the animated form → preview transition.*

---

## AI Pipeline & Gateway

```
Client Form → lib/validation.ts → lib/api-client.ts fetch
  └─► Route (/api/generate or /api/generate-general)
        ├─► lib/api-security.ts (IP rate-limit, deduplication, daily spend budget, concurrency slot)
        ├─► Dynamic JSON Schema construction (SECTION_TO_FIELD + environment hints)
        ├─► Algorithm section adds assumptions, complexity, and edge-case tests
        ├─► Deterministic tool/evidence checks; at most one full-response repair
        └─► lib/ai/client.ts (Retry policy & deadline budget thread)
              └─► lib/ai/gateway.ts (Free-only provider routing, failover, health tracking)
                    ├─► Groq Adapter (openai/gpt-oss-120b) — Primary
                    ├─► Gemini Adapter (gemini-3.8-flash) — Secondary
                    ├─► OpenRouter Adapter (cohere/north-mini-code:free) — Fallback
                    └─► Controlled 503 when all approved free capacity is unavailable
  └─► lib/piston.ts (supported single-language Code + Output requests only)
        ├─► Successful run: replace model output with captured stdout
        ├─► Compile/runtime error: one bounded regeneration attempt, then 502
        └─► Unavailable: retain model output but label it unverified
```

`AI_ALLOW_PAID_MODELS` defaults to `false`. In that mode, environment model
overrides outside the production allowlist are ignored, NVIDIA is never added
to routing merely because its key exists, and no paid emergency model is used.
NVIDIA remains registered only for the explicit manual provider check. The
Groq and Gemini credentials must also belong to free-tier/no-billing projects;
an application model allowlist cannot change an account's provider-side billing
plan.

### Generation Modes (Bulk Operations)

- **Accurate Mode (Sequential)**: Processes practicals sequentially using a single AI provider voice to ensure uniform tone and structure across an entire lab manual.
- **Fast Mode (Parallel Fan-out)**: Fans out generation across healthy, production-approved free providers only (up to 3 concurrent requests in flight), with per-chunk failover and ordered recombination. NVIDIA never participates.
- **Completion invariant**: `requested = succeeded + failed + pending`. The immutable requested identities live for the run, partial successes remain visible, retry submits only failed identities, and final PDF/DOCX export requires every requested identity to succeed.

---

## Global Subject Catalog

The catalog is powered by Supabase Postgres tables (`subject_branches` and `subjects`):
- **Branches**: 18 global engineering and science branches.
- **Global Subjects**: 278 global subject entries with abbreviations (e.g. `DAA`, `OOP`, `SEPM`), search aliases, and default section hints.
- **Custom User Subjects**: Users can create custom subjects stored locally (`localStorage`) or linked to their user account via RLS (`user_id = auth.uid()`).

---

## Authentication & Database Persistence Architecture

Supabase provides authentication and persistent server-side storage:
- **Authentication**: Email & password signup, sign-in, email verification, password reset, session refresh via `@supabase/ssr` middleware.
- **User Dashboard & Library**: Authenticated users can save generated practicals to the cloud, track revision history, tag favourites, and search saved manuals.
- **Row Level Security (RLS)**: Enforced across all 14 Supabase migrations. Custom user subjects and saved practicals are restricted to their owner (`auth.uid()`).
- **Free-project activity check**: Vercel Cron calls `GET /api/cron/supabase-health` once daily with `CRON_SECRET`. The server uses the anon/RLS client for `subject_branches.select("id").limit(1)`; it creates no user session, performs no write, and never uses the service-role key.
- **Verified project boundary (2026-09-28)**: local configuration, the only connected healthy project, and the live Vercel CSP all identify `vccygiaisrdbrzboehay`. A warning that named `iskwpuoogknbscczmipt` referred to a different project and was not evidence about this deployment.

---

## API Structure

### Core Generation & Utilities

| Route | Method | Purpose |
|---|---|---|
| `/api/generate` | `POST` | Generate Engineering Lab practical (single or bulk item) |
| `/api/generate-general` | `POST` | Generate General (non-programming) practical |
| `/api/code-studio` | `POST` | Generate single-file multi-tech code & simulated output |
| `/api/parse-file` | `POST` | Extract text from uploaded syllabus file and AI-parse into practicals |
| `/api/parse-practicals` | `POST` | AI-parse raw pasted text into practical definitions |
| `/api/cron/supabase-health` | `GET` | `CRON_SECRET`-protected, read-only Supabase database health request |
| `/api/dev/metrics` | `GET` | Developer metrics feed (token-gated by `DEV_DASHBOARD_TOKEN`) |

### v1 Saved Practicals API (`/api/v1/practicals`)

| Route | Method | Purpose |
|---|---|---|
| `/api/v1/practicals` | `GET` | List authenticated user's saved practicals |
| `/api/v1/practicals` | `POST` | Save a new practical to user library |
| `/api/v1/practicals/[id]` | `GET` | Fetch specific saved practical by ID |
| `/api/v1/practicals/[id]` | `PUT` | Update an existing saved practical |
| `/api/v1/practicals/[id]` | `DELETE` | Soft/hard delete a saved practical |
| `/api/v1/practicals/[id]/favorite` | `POST` | Toggle favourite status on a saved practical |
| `/api/v1/practicals/[id]/versions` | `GET` | Retrieve revision history for a practical |
| `/api/v1/practicals/[id]/restore-version` | `POST` | Restore a saved practical to a previous version |

---

## PDF & DOCX Client-Side Export Flow

- **Client Execution**: Rendered entirely in browser memory (`lib/labManualPdf.ts` via jsPDF, `lib/labManualDocx.ts` via docx).
- **Monospaced Code Styling**: Code blocks render in `Courier-Bold` monospace face across both PDF and DOCX exports.
- **Execution Contract**: `lib/execution-contract.ts` derives code filename, Java entry point, compile/run command, shell chaining, and represented stdin for preview, figure reconciliation, PDF, and DOCX.
- **Verification Boundary**: `outputVerification` records `verified` only for successful sandbox execution. Model output without a configured executor is labeled unverified in preview and exports. The local DAA review PDF is separately compiled and run with a JDK; it does not establish production sandbox availability.
- **Algorithm Review Sections**: When Algorithm is selected, the result contract includes assumptions, per-algorithm time/auxiliary/stored-output complexity, and edge-case tests with counts. Preview, PDF, and DOCX render them; older saved results remain optional-field compatible.
- **Diagram Boundary**: A multi-algorithm subsets/permutations/N-Queens result cannot use one generic diagram; matching diagram labels are required. Arrow-level semantic correctness still needs human review.
- **Terminal Skins**: Screenshot slots render user-uploaded images or canvas-synthesized terminal/VS Code outputs matching explicit **macOS** or **Windows** styling.
- **Figure Export Boundary**: `hooks/useAutoFigures.ts` settles headless bulk figure rendering before downloads enable. Exporters embed only valid assets and reserve no space for absent/corrupt figures.
- **Raster retention boundary**: identical screenshot specs share an in-flight render and a 40-entry LRU of completed captures; the practical's screenshot map owns the assets needed for its export, while the reusable cache cannot grow for the full tab lifetime.
- **Responsive PDF build**: combined Engineering export yields after each slot in both its measurement and render passes. A local 10-practical synthetic benchmark produced the same 21 pages and reduced median first-timer delay from 39.7 ms to 2.7 ms (20 yields), while median total build time changed from 39.4 ms to 44.8 ms; these are warm machine-local Node measurements, not universal browser timings.
- **Output State Boundary**: Completed bulk output is session-only and visible only while its `generationResultFingerprint` matches every defining input. Legacy persisted output keys are removed; form drafts remain a separate concern.
- **Bulk identity and recovery boundary**: `lib/practicals/bulk-manifest.ts` is the ordered source of truth for requested identities and slot status (`pending`, `generated`, `failed`, `manual`). Individual retry and manual entry replace content in the same slot; raw provider errors are reduced to safe categories before reaching the UI.
- **Canonical pagination boundary**: `lib/practicals/bulk-pagination.ts` owns the bounded reservation policy and ordered page plan. Combined PDF export measures successful footprints first, plans every generated/manual/failed slot, writes index page numbers from that plan, and renders real reserved pages for failed slots. PDF/DOCX partial exports never omit or renumber a requested practical.
- **Branding Front Matter**: PDF supports an optional certificate page, 5-column index, institution logo, enrolment identifier, and optional student name, department, academic year, and submission date. Missing personal fields stay blank; DOCX does not yet have certificate/index parity.
