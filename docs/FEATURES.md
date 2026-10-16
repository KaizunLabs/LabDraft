# LabDraft — Feature Specification

Last Updated: 2026-10-17

Status legend: ✅ Working · 🟡 Partial · 🔴 Broken · ❓ Needs Verification

### v2.0.9 release boundary

A custom 404 page, updated Privacy Policy, optional shared AI-limit store, fail-closed setting, and launch check prepare the application for a measured traffic rollout. Sitewide themed scrollbars and Code Studio's styled terminal appearance picker improve interface consistency. The picker changes presentation only; traffic capacity remains unverified without deployment configuration and a staging load test. See the [v2.0.9 release record](releases/v2.0.9.md).

### v2.0.8 release boundary

Code Studio offers five browser-persisted terminal appearances and four additional technology choices. Terminal appearance is display-only; sandbox execution still depends on the selected technology and configured runtime. The editor and output surfaces were checked in light/dark desktop and mobile layouts; see the [v2.0.8 audit](releases/v2.0.8-audit.md).

### v2.0.7 release boundary

The local candidate exposes explicit Save for completed Engineering/General single and bulk practicals. Generation and downloads do not automatically save. Dashboard Recent Saved Practicals and Favorites read the existing private Library; saved viewers preserve structured content and reuse PDF/DOCX exporters. Cloud saving, favorites, reload, and sign-out/sign-in persistence were verified locally against the existing Supabase project with disposable records, which were moved to recoverable Trash afterward.

v2.0.7 also expands search and subjects, adds interactive-program input controls and validation, improves progress truthfulness, and refreshes the homepage Library/preview behavior. Live usage increments remain unavailable until the server usage credential is configured; see [release verification](releases/v2.0.7.md).

---

## 1. Global App Shell & Visual System

The application operates inside a unified responsive app shell that provides consistent navigation, branding, and theme controls across all workstations and account pages.

- **Header Bar**: Three-zone header containing the retractable sidebar toggle, unified LabDraft brand mark, global search trigger (`Ctrl/Cmd + K`), theme toggle, and `HeaderAuthLink` (displays user avatar or Login button).
- **Retractable Sidebar**: Overlay sidebar supporting quick navigation to Engineering Lab, General Lab, Code Studio, User Dashboard, Saved Library, and `/about`.
- **Grain Texture & Themes**: High-contrast light and dark themes using a token-driven CSS system (`app/globals.css`). Includes subtle canvas grain texture overlay (`PageBackground.tsx`).
- **Icon Registry**: Single source of truth icon registry (`lib/icons.ts`) powered by Lucide React icons.
- **Responsive Layout**: Homepage cards, the shared header, and feedback controls use phone-, tablet-, and desktop-specific layouts with verified support from 320px upward.

Status: ✅ Working

Files involved:
- `components/shell/AppShell.tsx`, `AppHeader.tsx`, `AppSidebar.tsx`, `HeaderAuthLink.tsx`
- `components/PageBackground.tsx`, `lib/icons.ts`, `app/globals.css`

---

## 2. User Accounts, Supabase Auth & Dashboard

Integrated user account system built on Supabase Auth and Postgres RLS.

- **Authentication Flows**: Email/password sign-up with email confirmation, sign-in, session refresh via `@supabase/ssr` middleware, and sign-out.
- **Account Dashboard (`/dashboard`)**: Displays user profile stats, generation metrics, subscription status, and quick links to recent practicals.
- **Saved Practicals Library (`/dashboard/practicals`)**: Centralized repository for user-saved practicals with instant search, lab type filtering, favourite toggles, version history modal, and soft deletion/restoration.
- **v1 API Endpoints**: 8 `/api/v1/practicals` endpoints providing CRUD operations, version restoration, and favorite toggling.

Status: ✅ Working

Files involved:
- `app/(auth)/login/page.tsx`, `app/(auth)/signup/page.tsx`
- `app/dashboard/page.tsx`, `app/dashboard/practicals/page.tsx`
- `app/api/v1/practicals/*`
- `components/auth/*`, `components/dashboard/*`, `lib/supabase/*`

---

## 3. Engineering Lab Manual Generation (Cosmetic Name for `programming`)

Generates comprehensive practical manuals for engineering, computer science, and IT laboratory courses.

- **Cosmetic Rename Note**: UI copy presents this feature as **Engineering Lab Manual**. Internal identifiers (Postgres lab_type enum `'programming'`, `?type=programming` URL param, and internal code variables) remain unchanged.
- **Section Configuration**: Selectable aim, theory, algorithm, code, output, and conclusion sections.
- **Comment-Free Code**: Generated code blocks are strictly stripped of comments at the API boundary via `lib/codeFormat.ts`.
- **Execution Contract**: Accepted code, filename, Java public class, compile/run command, represented stdin, preview, and exports share one canonical descriptor.
- **Algorithm Analysis**: Selecting Algorithm requests assumptions, time and space complexity (auxiliary versus stored answers), and normal/edge-case test counts. Preview, PDF, and DOCX preserve these optional fields.
- **Output Verification**: For supported single-language Code + Output requests, a configured Piston sandbox replaces model output with captured stdout after successful execution. An unavailable executor leaves expected output explicitly unverified; compiler/runtime failures do not become program output.
- **Program Input Behavior**: Auto mode requires runtime input for app-like aims such as calculators and menus while preserving self-contained algorithm demonstrations. User input and Fixed sample modes let the student override that choice. Interactive candidates that hard-code the example are rejected before export.
- **Tool/Evidence Consistency**: Terminal practicals reject split Metasploit state, HTTP status presented as exploit proof, absolute fabricated success claims, and tool/command screenshot mismatches. One bounded regeneration is allowed; unresolved candidates fail explicitly.
- **Diagram Scope**: Multi-algorithm subset/permutation/N-Queens practicals require matching algorithm-specific diagram labels, but the user must still review the arrows and content.
- **Terminal Output Skins**: Output figures support explicit **macOS** and **Windows Terminal** visual styles. The current default remains macOS; an explicit user choice wins over reference/default inference.

Status: ✅ Tested and deployed; local review PDFs remain approval artifacts

Files involved:
- `app/practical/page.tsx`, `components/PracticalSingleForm.tsx`
- `components/EnvironmentField.tsx`, `lib/codeFormat.ts`, `lib/screenshots/skins/terminal.ts`
- `app/api/generate/route.ts`, `lib/piston.ts`, `lib/ai-types.ts`, `lib/execution-contract.ts`

---

## 4. Subject Typeahead Picker

A fast typeahead selector for Engineering Lab Manual generation:

- **Catalog Index**: Searches 278 global subjects across 18 branches (`lib/subjects/catalog.ts`).
- **Language Suggestions**: Committing an unambiguous catalog subject can suggest C, C++, Java, Python or SQL. Manual language changes remain authoritative.
- **Smart Matching**: Matches on exact subject names, standard abbreviations (e.g. `DAA`, `OOP`, `SEPM`, `DSA`), and hidden search aliases.
- **Custom User Subjects**: Users can create custom subjects saved locally in `localStorage` or synced to their account via Supabase.
- **Commit Semantics**: Pointer/touch selection commits and closes immediately without a focus-triggered reopen; Arrow keys, Enter, Escape, and later focus remain usable.

Status: ✅ Working

Files involved:
- `components/subjects/SubjectPicker.tsx`
- `lib/subjects/catalog.ts`, `lib/subjects/search.ts`, `lib/subjects/local-store.ts`
- `supabase/migrations/20260807120000_subject_catalog.sql`

---

## 5. Bulk Practical Generation & Modes (Accurate vs Fast)

Generates complete multi-practical lab manuals in a single workflow using syllabus files, pasted lists, or manual entry.

- **Accurate Mode (Sequential)**: Processes practical items sequentially using a single AI provider voice to ensure tone and formatting consistency.
- **Fast Mode (Parallel Fan-out)**: Fans out generation across providers with up to 3 practicals in flight simultaneously. Ideal for fast manual compilation.
- **Input Methods**: File upload (`.pdf`, `.docx`, `.doc`, `.pptx`, `.ppt`, `.csv`, `.xlsx`, `.txt`, `.rtf`, `.md`, `.markdown`, `.odt`), raw syllabus paste, or step-by-step entry.
- **Output Lifecycle**: Completed results are session-only and tied to a stable fingerprint of all generation-defining inputs. Input drafts remain independent; Start Over and workflow/context changes remove stale output and download actions.
- **Permanent Manifest**: Every requested practical keeps its original number, title/aim, order, and status (`pending`, `generated`, `failed`, or `manual`) for the life of the current run.
- **Failure Recovery**: Each failed card shows a safe failure category and offers both per-slot retry and structured manual completion. Manual output is labelled as supplied by the user and never runtime verified.
- **Partial Export Without Data Loss**: PDF/DOCX export remains available after individual failures. The original slot stays in the document and index; failed items receive bounded reserved pages with formal manual-completion copy, while generated and manual items render normally.
- **Canonical PDF Pagination**: A two-pass plan measures generated items, applies one deterministic reservation policy to failures, and then renders the index and body from the same plan. Replacing a failed slot recalculates later page numbers without renumbering practicals.

Status: ✅ Working

Files involved:
- `components/PracticalBulkForm.tsx`, `GeneralBulkForm.tsx`
- `hooks/useBulkPracticalGeneration.ts`, `hooks/useBulkGeneralPracticalGeneration.ts`
- `app/api/parse-file/route.ts`, `app/api/parse-practicals/route.ts`

---

## 6. General Lab Practical Generation (Non-Programming)

Generates practical write-ups for natural, physical, life, health, and applied science laboratory courses.

- **Subject Categories**: 18 branches covering physics, chemistry, biology, biotechnology, environmental science, and applied engineering.
- **Structured Sections**: Custom section hints per discipline (e.g. "Materials Required" and "Media/Reagents" for wet labs vs "Apparatus" for physical labs).
- **Observation Tables & Diagrams**: Renders structured observation tables and SVG diagrams.

Status: ✅ Working

Files involved:
- `app/practical/page.tsx`, `components/GeneralPracticalForm.tsx`
- `lib/general-practical.ts`, `app/api/generate-general/route.ts`

---

## 7. Generator UX & StageBar Progress

Streamlined workstation user experience with zero premature previews.

- **Form → Preview Transition**: Clicking "Generate" triggers a smooth animated transition from form inputs to the results preview using `GeneratorChrome` and `GeneratorPreview`.
- **StageBar Component**: Real-time progress bar (`components/ui/StageBar.tsx`) showing active generation stages (Theory, Algorithm, Code, Figures, PDF).

Status: ✅ Working

Files involved:
- `components/generator/GeneratorChrome.tsx`, `GeneratorPreview.tsx`
- `components/ui/StageBar.tsx`, `hooks/useGenerationProgress.ts`

---

## 8. Code Studio Workstation

Single-file multi-technology code generation and output execution workstation.

- **Dual Modes**: **Generate** (prompt → code & expected output) and **Simulate** (paste code → execution output).
- **Stack Support**: Multi-technology selection (e.g., HTML + CSS + JS, Python + SQL).
- **Execution Engine**: Optional Piston sandbox execution via `PISTON_URL`, with labelled AI simulation fallback when unconfigured.
- **Terminal Appearance**: Select macOS Terminal, Windows Terminal, PowerShell, VS Code Terminal, or Kali Linux Terminal chrome. The preference is browser-local and never changes execution.
- **Technology Choices**: Includes R, Ruby, Lua, and Kali Linux Commands alongside the existing languages and stacks.
- **Image Capture**: Exports the black output canvas with only the raw result text and optional display path.

Status: ✅ Working

Files involved:
- `app/code-studio/page.tsx`, `app/api/code-studio/route.ts`
- `components/VsCodeChrome.tsx`, `lib/code-studio-terminal.ts`, `lib/piston.ts`

---

## 9. Client-Side PDF & DOCX Exports

Generates PDF and Word drafts directly inside the client browser; users should review generated content and complete certificate details before submission.

- **PDF Export**: Built with `jspdf`. Features double border frames, optional certificate page, 5-column index table, per-page institution headers, roll number footers, and embedded figure captures.
- **DOCX Export**: Built with `docx`. Generates matching Word documents.
- **Monospaced Code Rendering**: Code blocks render in `Courier-Bold` across PDF and DOCX exports for legibility.
- **Terminal Skins**: Renders figure screenshot slots in macOS or Windows Terminal style.
- **Submission-Ready Figure Policy**: PDF/DOCX embed only valid rendered or user-uploaded assets. Missing/corrupt figures are omitted without placeholder boxes or reserved pages; bulk downloads wait for automatic figure rendering to settle.
- **Responsive Bulk PDF**: Combined Engineering PDF generation yields between practicals so browser timers and paint can progress. Generated screenshot specs reuse a bounded 40-entry LRU capture cache with in-flight de-duplication.
- **PDF Text Safety**: Unsupported Base-14 punctuation is normalized to stable ASCII, long prose/code is wrapped inside the content frame, and algorithm numbering is normalized once while retaining nested substeps.
- **Problem vs. Aim**: Engineering results preserve the original problem statement as the practical heading and render the generated concise objective as Aim only when it is meaningfully distinct.
- **DAA Review Presentation**: Concise index titles, a separate full problem statement, one `Figure:` caption prefix, analysis/test-case tables, three top-to-bottom algorithm flowcharts, readable code continuations, and a visible verified/unverified output note.
- **Certificate Identity**: Student name, department, academic year, and submission date are optional PDF certificate fields; missing values are not fabricated. DOCX certificate/index front matter is still pending.

Status: ✅ Export and DAA review additions tested and deployed

Files involved:
- `lib/labManualPdf.ts`, `lib/labManualDocx.ts`
- `components/DownloadPdfButton.tsx`, `components/DownloadDocxButton.tsx`

---

## 10. Product Tour & Interactive Tutorial (`/about`)

Dedicated product explanation page featuring a slimmed landing page architecture and interactive walkthrough.

- **HowToUse Component**: Animated five-step tutorial guiding users through selecting a lab type, configuring subjects, bulk generation, previewing, and PDF exporting.
- **Slimmed Landing Page**: Clean fold experience on `/` with deep links to `/about` for comprehensive product overview.

Status: ✅ Working

Files involved:
- `app/about/page.tsx`, `components/about/HowToUse.tsx`
- `components/HomePageContent.tsx`, `components/HomeHero.tsx`

---

## 11. AI Gateway & Multi-Provider Engine

Resilient free-only production gateway routing model calls through three approved providers:

- **Failover Chain**: **Groq (`openai/gpt-oss-120b`)** → **Gemini (`gemini-3.8-flash`)** → **OpenRouter (`cohere/north-mini-code:free`)** → controlled temporary-capacity error.
- **Paid Routing Guard**: Paid models are disabled by default. NVIDIA remains registered for manual diagnostics but never receives production or Fast bulk traffic.
- **Provider Health Tracking**: Automatic failure counting, health cooldowns, and seamless fallback without user disruption.
- **Concurrency & Rate Controls**: IP rate limits, duplicate suppression, daily spend accounting, and max 3 concurrent execution slots.

Status: ✅ Working

Files involved:
- `lib/ai/gateway.ts`, `lib/ai/config.ts`, `lib/ai/health.ts`, `lib/ai/client.ts`
- `lib/ai/providers/*`

---

## 12. Global Search & Command Palette (`Ctrl/Cmd + K`)

Universal command palette accessible from anywhere in the application.

- **Keyboard First**: Arrow navigation, fuzzy matching, recent search memory.
- **Form Pre-selection**: Selecting any search result navigates directly to the workstation with lab type, subject, language, or mode pre-selected.

Status: ✅ Working

Files involved:
- `components/GlobalSearch.tsx`, `components/GlobalSearchDialog.tsx`
- `lib/search-index.ts`, `lib/deep-link.ts`

---

## 13. Developer Telemetry Dashboard (`/dev`)

Operator dashboard providing live telemetry on provider status and server metrics.

- **Metrics Display**: Provider latency, error rates, cooldown status, daily request counts, token usage distribution, and live request feed.
- **Token Protection**: Protected by `DEV_DASHBOARD_TOKEN`. Returns 404 when disabled or unauthorized.

Status: ✅ Working

Files involved:
- `app/dev/page.tsx`, `app/api/dev/metrics/route.ts`, `lib/dev-auth.ts`, `lib/ai/metrics.ts`

---

## 14. Read-Only Database Activity Check

Vercel Cron invokes a protected server route once per day to perform one minimal Supabase read. The route uses the existing anonymous/RLS client, creates no authentication session, performs no write, and never requires the service-role key.

The 2026-09-28 read-only configuration check found one connected healthy
project and a matching live Vercel CSP reference: `vccygiaisrdbrzboehay`.
No schema, policy, credential, or project-setting change was made.

Status: ✅ Working

Files involved:
- `app/api/cron/supabase-health/route.ts`, `vercel.json`
