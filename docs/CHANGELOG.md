# LabDraft — Changelog

Reconstructed from git history on 2026-07-22. Versions below are retrospective
groupings; the project has shipped continuously from `main`.

v2.0.9 was published to production on 2026-10-17. High-traffic campaign prerequisites remain open.

## v2.1.0 — 2026-12-12 — Faster Pages & Release Readiness

- Replaced the shared animated backdrop with static gradients and stopped custom cursor updates when the pointer settles.
- Deferred Word export, image capture, and sign-in dependencies until the associated action. Reduced automatic route prefetches in the main navigation.
- Included shared Redis limits, durable generation and Code Studio counters, and weekly PDF allowances in the staging candidate.
- Recorded [staging performance measurements and release gates](releases/v2.1.0.md).

## v2.0.9 — 2026-10-17 — Traffic Readiness & Interface Polish

- Clarified the Privacy Policy's current data handling. No ad provider, script, or cookie was introduced.
- Added an opt-in shared Redis rate-limit path and a fail-closed setting for AI requests when distributed checks are required but unavailable. Production traffic capacity still needs deployment configuration, provider quota review, and a representative staging load test.
- Added a configuration and read-only Redis launch check, a server-side DOCX ZIP expansion preflight, and reduced redundant Supabase Auth refreshes on account routes.
- Updated direct dependencies and Next.js within the current major release. Remaining transitive advisories are tracked in Known Issues.
- Styled page and nested scrollbars for light and dark themes, including code surfaces. The Code Studio terminal appearance selector now matches site controls and supports keyboard navigation while preserving the existing display-only choices.
- Verification and launch limitations are recorded in [the v2.0.9 release record](releases/v2.0.9.md).

## v2.0.8 — 2026-10-03 — Code Studio Terminal & Readability

- Added selectable macOS Terminal, Windows Terminal, PowerShell, VS Code Terminal, and Kali Linux Terminal appearances. The choice is saved in the browser and changes presentation only, not execution or AI prompts.
- Added R, Ruby, Lua, and Kali Linux Commands to the Code Studio technology picker. Kali is identified as a command environment, not a programming language.
- Tuned the editor and terminal surfaces to the site's restrained palette. Terminal output stays on a black canvas in both themes; the output image contains raw result text without window controls, badges, or placeholders.
- Kept real sandbox output and AI-predicted output explicitly distinguished outside the terminal canvas.
- Verification and limitations are recorded in [the v2.0.8 audit](releases/v2.0.8-audit.md).

## v2.0.7 — 2026-10-01 — Search, Interactive Code & Library Polish

- Refreshed the public roadmap from current source: shipped capabilities now appear under Completed, active work focuses on reliability and output quality, and speculative commitments were replaced with specific future improvement areas without dates or version promises.
- Global search now indexes Engineering subjects, curriculum aliases and account destinations. Kali Linux and image-processing queries lead to their relevant generators instead of unrelated fuzzy matches.
- Programming subject selections suggest a language only for unambiguous cases such as C, C++, Java and Python; a user's later manual language choice always wins.
- Auto/User input/Fixed sample controls define how generated programs receive values. App-like aims such as calculators require runtime input, validation and a usable workflow; deterministic checks reject hard-coded replacements.
- Generation status uses observable request/check/result phases with real elapsed time instead of invented section-by-section progress or an ungrounded ETA.
- The homepage Library action now opens saved practicals. Its drafting preview has six examples and varies the first example per visit.
- The global catalog adds 10 curriculum-backed image-processing, Python OOP, privacy, AI-security, mobile-security, cloud-security, IoT-security and penetration-testing subjects.
- Terminal response parsing accepts explicit silent stdout and absent stdin while retaining required field types, scenarios, section validation, and educational evidence boundaries.
- Shell execution descriptors, screenshot specs, previews, and PDF terminal titles preserve the effective Kali/Linux/Bash/PowerShell/CMD environment independently of window chrome.
- Subject search keeps relevance ranking when displaying branch groups, including AI, DSA, DAA, and DBMS matches.
- Signed-in generation routes check account quota and await one best-effort atomic usage increment per successful logical practical. Dashboard adds a UTC calendar-month total and displays unavailable usage honestly.
- Explicit Save actions expose the existing RLS-protected Library for Engineering and General single/bulk results. Stable save IDs prevent duplicate network retries; saved results retain structured sections and export controls.
- Verification and the remaining Supabase operation are recorded in [the release record](releases/v2.0.7.md).

## v2.0.6 — 2026-09-28 — Bulk Input & Capacity Recovery

### Fixed

- Engineering aims up to 2,000 characters now pass the same limit in single and bulk forms, bulk preflight, and `/api/generate`. Parsed or uploaded batches check every item before replacing existing results or sending any generation request.
- Permanent client errors are not reassigned to other providers. Short provider capacity cooldowns return a bounded retry delay; Automatic recovery waits and retries while the practical stays pending. Exhausted capacity still settles visibly as a real failure.
- The side queue now displays the permanent parsed manifest after a pasted batch starts, including every original practical identity.
- General Bulk keeps its 200-character title limit in the shared editor and checks all resolved titles before generating.

### Verification

- The supplied seven-item PDF showed six descriptions over the previous 500-character API limit; production logs for that incident showed six HTTP 400 responses without provider attempts and one generated item.
- Direct local `/api/generate` requests for the first two original long DSA aims returned valid results. A later request hit a real Groq free-tier tokens-per-minute limit, demonstrating the separate capacity failure.
- A local browser Engineering run showed 3 pending without failure cards, waited through a real 503 capacity response, and completed 3/3. Its PDF and DOCX downloaded; the PDF had no reserved pages and the DOCX archive validated.
- A local browser General run showed 2 pending without failure cards and completed 2/2.
- The local provider diagnostic passed Groq and OpenRouter structured requests. Gemini returned HTTP 403 for the configured project; NVIDIA remains diagnostic-only.

## v2.0.5 — 2026-09-28 — Bulk State & Free AI Failover

### Fixed

- Engineering and General failure recovery cards now read only genuinely failed manifest slots. Pending and retried slots stay in the queue without failure actions.
- The side queue now uses the permanent manifest, so a manually completed practical reads as done rather than queued.
- Provider-specific content refusals can move to the next approved free provider without retrying the refusing provider or cooling it for unrelated requests. Malformed application requests remain terminal.
- The unavailable OpenRouter free model was replaced by `cohere/north-mini-code:free`, a zero-priced model that passed repeated structured-response probes; paid-model overrides remain gated.
- Final provider policy refusals receive a distinct generic API error instead of being misreported as exhausted free-tier capacity.

### Verification

- A local browser run with controlled API responses observed 10 pending Engineering slots without failure cards, then 8 generated and 2 genuine failures. Per-item retry, manual completion, and PDF/DOCX partial and complete exports preserved the original practical identities.
- General Bulk showed the same pending/failure separation; a three-item Engineering Fast run completed with concurrent controlled responses.
- Local direct `/api/generate` probes for a harmless stack exercise and isolated cybersecurity education both returned HTTP 200 with valid results.
- `npm run ai:check` results and complete project gates are recorded in the [release record](releases/v2.0.5.md).

## v2.0.4 — 2026-09-28 — Bulk Generation Status Hotfix

### Fixed

- Pending bulk manifest slots are no longer rendered through the red failed-practical recovery card while generation is still running.
- Active Engineering and General bulk runs now show **Generating your lab manual** instead of **Partial manual ready to export**.
- The success icon is shown only for a fully completed manifest.
- PDF/DOCX download actions remain disabled until the active run settles; pending slots still remain in the immutable manifest for correct numbering and pagination.
- Retry/manual-completion controls are reserved for genuinely failed items after generation settles.

### AI availability check

- The configured Groq primary model remains `openai/gpt-oss-120b`; no provider or paid-model migration is part of this hotfix.
- A minimal live request to the deployed `/api/generate` endpoint returned HTTP 200 on 2026-09-28, confirming that the production AI path currently has at least one working configured provider.
- Secret values and individual provider credentials were not exposed or read. The existing `npm run ai:check` remains the sanitized per-provider diagnostic when run in an environment with the deployment credentials.

### Regression coverage

- Added focused coverage for the all-pending in-flight state and its user-facing heading.
- v2.0.3 failed-slot recovery, manual completion, reserved-page pagination, and export behavior remain unchanged.

## v2.0.3 — 2026-09-27 — Generator & Export Correctness

### Reliability and release follow-up (2026-09-28)

- Engineering and General bulk runs now keep a permanent ordered manifest with
  original number/title identity. Failed slots expose safe per-item retry and
  structured manual completion; partial PDF/DOCX exports retain every slot and
  use real reserved pages instead of omitting failures.
- Added a deterministic bounded reservation estimator and two-pass PDF page
  plan. Index entries come from the same plan as rendered bodies, and later
  page numbers are recalculated when retry/manual content changes a footprint.
- Added deterministic tool/evidence checks with one bounded repair for split
  Metasploit state, HTTP status used as execution proof, fabricated absolute
  success claims, and screenshot-tool/command mismatches. Simulated terminal
  output is explicitly marked unverified in preview, PDF, and DOCX.
- Combined Engineering PDF generation now yields between practicals. Repeated
  screenshot specs share in-flight work and a bounded 40-entry LRU capture
  cache instead of an unbounded tab-lifetime cache.
- Added safe reproducible DAA and 10-practical Metasploit-workshop PDF fixtures.
  The latter makes no live target or offensive-security request.
- Confirmed the local configuration, connected healthy Supabase project, and
  live Vercel CSP all use `vccygiaisrdbrzboehay`. The production schema matched
  all 14 tracked migrations, so the empty migration-history table was repaired
  by recording only those timestamps and rebasing the Git branch. No migration
  SQL, grant, RLS policy, Auth setting, or application row changed.
- Added concise GitHub repository metadata, release labels, two no-date
  milestones, and six source-backed issues for genuine unresolved work.

### DAA Practical 1 correction addendum (local review)

- Corrected the source/output mismatch with a compiled Java regression
  example; normal, duplicate, empty, and N-Queens zero-solution cases now
  include explicit counts.
- Added algorithm-specific flowcharts, complexity and output-space analysis,
  test tables, concise headings and index entries, normalized captions, and
  optional certificate details to the result/export path.
- Live generated output is labeled verified only after successful sandbox
  execution; otherwise it remains explicitly unverified. Compiler failures
  are not exported as program output.
- Created and page-checked a revised local PDF for approval. The detailed
  correction and verification steps are in `docs/releases/v2.0.3.md`; the
  source corrections are shipped while the generated review artifact remains
  intentionally untracked.
- Synced the active README, architecture, feature, limitation, roadmap,
  bug-log, documentation-index, and public-changelog descriptions with this
  release follow-up; historical release/audit snapshots remain unchanged.

### Fixed

- Searchable subject, language, and environment selectors now close after a
  pointer/touch commit without immediately reopening from focus restoration;
  keyboard behavior and combobox/listbox semantics remain intact.
- Completed Engineering and General bulk results are no longer restored from
  prior sessions. In-session output is invalidated when a generation-defining
  input changes, while user input drafts remain independent.
- PowerShell, CMD, Bash, Terminal, Linux, Kali, and IDE environments retain
  their concrete identity through prompts, screenshots, preview, PDF, and DOCX.
- Explicit Windows/macOS terminal style reaches terminal and VS Code figures,
  with shell-matching window chrome and commands.
- Java public class, source filename, compiler command, run command, stdin
  values, and output transcript now share one execution descriptor.
- PDF/DOCX omit missing or corrupt screenshot assets instead of exporting
  placeholder boxes; automatic bulk figures settle before downloads enable.
- PDF prose converts unsupported Base-14 punctuation to safe ASCII, algorithm
  numbering is single-source and hierarchy-aware, and problem statements no
  longer repeat as identical Aim sections.
- Output/Conclusion pagination keeps the pair together when they fit on a fresh
  page, reducing isolated section endings.
- Generator forms no longer widen past 320/375/390 px phone viewports: selector
  tracks can shrink, long configuration tabs stack, and lab-type tabs wrap.

### Repository hygiene

- Removed the unreferenced `coderabbit-test.md` scratch document and obsolete
  `docs/screenshots/Hero.png` / `docs/screenshots/labdraft-demo.gif` assets.
- Removed the unused direct `puppeteer` dependency and pruned its orphaned
  packages from the local install.

### Verification

- Focused regression coverage added for selector focus commits, output-state
  fingerprints, environment resolution, terminal desktop propagation, Java
  execution contracts, PDF/DOCX screenshot behavior, algorithm normalization,
  and unsupported PDF punctuation.
- A deterministic three-practical DAA manual is generated and rendered page by
  page during the release audit; generated audit files are not committed.
- Final local gates: 55 Vitest files / 789 tests, 143 isolated PostgreSQL
  migration/RLS/rollback checks, TypeScript, ESLint, production build,
  dependency-tree validation, and `git diff --check` all pass.
- Browser interaction covered Engineering/General Single and Bulk flows,
  subject/language/environment/technology selectors, custom values, keyboard
  dismissal, Windows terminal selection, and 320/375/390/768/1024/1440 px
  layout measurements without a live AI request.

## v2.0.2 — 2026-09-21 — Reliability & Responsive Polish

### AI reliability and cost controls

- Enforced the production failover order Groq → Gemini → OpenRouter free route → controlled temporary-capacity error.
- Added a free-model allowlist and disabled paid-model routing by default; NVIDIA remains available for manual diagnostics only and never receives production or Fast bulk work.
- Propagated task types through generation and parsing routes, tightened provider health/quota categorization, and fixed standalone `TPD` quota detection.
- Added `npm run ai:check`, an explicit manual provider diagnostic with sanitized status output and no participation in normal builds or unit tests.

### Database operations

- Added a `CRON_SECRET`-protected daily Vercel Cron request that performs one minimal read-only Supabase query.
- The health request creates no users or sessions, writes no rows, and does not use the service-role key.

### Mobile and tablet polish

- Removed feedback-button collisions with homepage cards and feedback fields on mobile/tablet layouts.
- Reworked feedback categories into stable responsive rows with 44px touch targets and accessible pressed states.
- Improved homepage card density and page padding from compact 320px phones through tablets.
- Delayed desktop-only header controls until sufficient width is available, preventing navigation and action overlap.

### Verification

- 50 test files and 762 tests passing.
- TypeScript, ESLint, production build, and responsive production-browser checks passing.

## v2.0.1 — 2026-08-14 — P1 Generator Experience & Visual Polish

### Critical Fix

#### Groq Model Migration (2026-08-14)
- **Migrated Groq default model from `llama-3.3-70b-versatile` to `openai/gpt-oss-120b`**: The previous model is being decommissioned by Groq on 2026-08-16. GPT OSS 120B is a 120B-parameter model with 131K context window, 65K output ceiling, ~500 tok/s on Groq LPU, and strong JSON-schema adherence — a direct quality upgrade from the outgoing 70B model.

### Added & Redesigned

#### P1-E: Execution Environment & Shell Redesign
- **Searchable Environment Picker (`EnvironmentField.tsx`)**: Polished command-palette combobox picker supporting explicit execution environment selection (*Bash / Shell*, *PowerShell*, *CMD*, *Terminal*, *Kali Linux*, *IDE / Code Editor*, and *Auto-detect*) with keyboard navigation (`ArrowUp`/`ArrowDown`/`Enter`/`Escape`) and search filtering.
- **OS / Platform Descriptions**: Concise secondary badges (e.g., `Unix / Linux / macOS shell`, `Windows PowerShell`, `Windows Command Prompt`) with collision-free truncation preventing layout jumps.
- **Terminal Figure Style & Smart Defaults**: Restored `Terminal style` selector (`[ macOS ] [ Windows ]` tabs with descriptive copy) across Single and Bulk flows. Automatically suggests appropriate OS window chrome for Windows (`PowerShell`, `CMD`) and Unix (`Bash`, `Kali`) shells while preserving full manual toggle override.
- **Preserved Environment Resolution**: 100% backward compatibility maintained for generation prompts, steps parsing (`steps[]`), tool-native screenshots, and PDF/DOCX exporters.

#### P1-F: Green Volumetric Lighting
- **Atmospheric Visual Treatment (`PageBackground.tsx`, `globals.css`)**: Minimal, cinematic sage/olive ambient volumetric illumination layers (`.volumetric-beam-top`, `.volumetric-beam-center`, `.volumetric-beam-right`) providing subtle depth behind generator cards.
- **Dark & Light Mode Tuning**: Primary dark mode tuning (`--ld-volumetric-alpha: 0.075`) preserves high-contrast readability (15.15:1 text contrast) and sharp card borders; light mode tuning (`--ld-volumetric-alpha: 0.025`) maintains clean paper aesthetics without muddy tints.
- **Subtle Motion & Accessibility**: Ultra-slow 32s–40s GPU-accelerated drift animations with complete `@media (prefers-reduced-motion: reduce)` support rendering static fields.
- **Zero Control Obstruction**: Placed in the fixed background layer with `pointer-events-none` ensuring zero interference with clicks, focus, scrolling, or dropdown interactions.

#### P1-D: Language Picker & Technology Stack Input
- **Searchable Language Combobox (`LanguagePicker.tsx`)**: Full-featured combobox picker with display labels, secondary descriptions (e.g. `Shell / Terminal`), keyboard navigation, and instant search filtering.
- **Interactive Technology Stack Tag Input (`TechMultiSelect.tsx`)**: In-flow tag combobox supporting multi-technology selection, chip management (`Backspace` / click removal), and custom technology creation without focus loss.
- **Local Persistence for Custom Technologies**: User-typed custom languages and technologies persist across sessions in `localStorage` under `labdraft_custom_languages`.

#### P1-C: Configuration Architecture & Layout
- **Tabbed Configuration Panel (`ConfigurationPanel.tsx`)**: Segmented advanced options into 3 clean tabs (*Execution & Environment*, *Structure*, *Formatting & References*) across Engineering Single, Engineering Bulk, General Single, and General Bulk forms with natural, unconstrained height expansion.
- **Full-Width Workstation & Subordinate Practical Number**: Repositioned Practical Number into a compact `Practical # [1]` badge input inside the Aim header line, allowing the language selector to occupy 100% width.
- **Compact Mode Switcher (`SegmentedControl.tsx`)**: Compact Apple/Linear-style segmented control for switching between Single Technology and Technology Stack modes.

#### Authentication & Reliability
- **Auth Session Desync Fix**: Fixed client-server session desync in `lib/supabase/middleware.ts` by clearing stale session cookies on `invalid_grant` / `refresh_token_not_found` errors.

---

## v2.0.0 — 2026-08-08 — User Accounts, Subject Catalog & System Overhaul

*Note: v2.0.0 represents the complete platform rebuild shipped continuously since v1.0.6 (spanning July 30, 2026 through August 8, 2026). No versions shipped in between; v2.0.0 captures the entire architectural shift to server-side persistence, global app shell, 268-subject catalog, and multi-provider bulk generation.*

### Added

#### User Accounts & Cloud Storage (2026-07-30)
- **Supabase Auth Integration**: Full authentication flow via `@supabase/ssr` supporting email/password registration, sign-in, email confirmation, magic links, and Google / GitHub OAuth.
- **Session Refresh Middleware**: Server-side token refresh in `middleware.ts` preserving HTTP-only session cookies across navigations.
- **Capability & Viewer Layer**: `getViewer()` server helper evaluating user authorization against a capability matrix.
- **User Dashboard (`/dashboard`)**: Signed-in workspace presenting generation usage, quota status, recent practicals, favourites, and account profile summary.
- **Saved Practicals Library (`/dashboard/practicals`)**: Cloud-saved practicals list with search, sorting, and favourite toggling.
- **v1 Practicals REST API (`/api/v1/practicals`)**: 8 REST API routes for listing, creating, reading, updating, versioning, diffing, restoring, and deleting user practicals backed by Supabase RLS.

#### Global App Shell & Design System (2026-07-31 — 2026-08-06)
- **Global App Shell (`AppShell.tsx`)**: Reusable application shell wrapping all routes with a three-zone header, retractable overlay sidebar, theme controls, and background grain texture.
- **Icon Registry (`lib/icons.ts`)**: Single-source icon registry mapped from `lucide-react` with standardized geometry (`ICON_SIZE = 17`, `ICON_STROKE = 1.6`).
- **Shared Design Primitives (`components/ui`)**: Unified component primitives (`Button`, `ButtonLink`, `Eyebrow`, `UnderlinedInput`, `GlassSelect`, `DraftingDocument`).

#### Global Subject Catalog (2026-08-07 — 2026-08-08)
- **Subject Catalog Database Schema**: `subject_branches`, `subjects`, and `user_custom_subjects` tables with RLS policies and seed data.
- **Curated Catalog Data**: 268 verified global subjects across 18 engineering and natural science branches.
- **Typeahead Subject Picker (`SubjectPicker.tsx`)**: Interactive subject selection matching names, course abbreviations (`DAA`, `OOP`, `SEPM`), and hidden aliases.
- **Private Custom Subjects**: Local and database custom subject creation for unlisted course topics.

#### Generation Engine & Workstation (2026-08-06)
- **Accurate vs Fast Bulk Generation Modes**: Sequential single-voice generation ("Accurate") vs parallel multi-provider fan-out ("Fast") with up to 3 concurrent practicals in flight.
- **StageBar Progress Component (`StageBar.tsx`)**: Real-time progress bar replacing legacy stepper panels.
- **Terminal Figure Skins**: Choice between macOS Terminal and Windows Terminal visual skins for command-line figures.

#### Documentation & Product Tour (2026-08-06 — 2026-08-08)
- **Product Tour Page (`/about`)**: Interactive 5-step "How to Use" animated walkthrough.
- **Comprehensive Project Docs**: Complete rewrites of `ARCHITECTURE.md`, `DATABASE.md`, `FEATURES.md`, `KNOWN_ISSUES.md`, `ROADMAP.md`, `BUGS.md`, and `README.md`.

### Changed
- **Engineering Lab Manual Naming**: Renamed "Programming Lab" to "Engineering Lab Manual" throughout the user interface while preserving backend `lab_type = 'programming'` database compatibility.
- **Landing Page Streamlining**: Cut landing page fold length by 55%, moving extended tour and feature breakdowns to `/about`.
- **Workstation UX**: Deferred preview rendering until the "Generate" button is clicked, with animated form-to-preview transitions.
- **Monospaced Export Typography**: Enforced `Courier-Bold` monospace face for code blocks across all client-side PDF and Word DOCX exports.

### Fixed
- **Auth Redirect Target**: Set default post-login redirect fallback to `/dashboard` when `next` parameter is omitted or `"/"`.
- **Background Grain Blend**: Fixed CSS stacking-context isolation bug that prevented background grain from rendering past page folds.
- **Bulk Queue Display**: Deferred bulk queue panel display until generation actively begins.
- **Shell Auto-Detect Regex**: Fixed PowerShell/cmd/zsh shell auto-detection falling back to IDE skin due to word-boundary regex (`\bshell\b`).
- **Result Card Borders**: Fixed content overflow bleeding past card borders in practical result views.

### Removed
- **Orphaned Components**: Deleted dead unreferenced components `HeroLogoMark.tsx`, `PillToggleGroup.tsx`, and `AuthNavButton.tsx`.


## v1.0 — 2026-07-06

- Initial LabDraft release: AI practical generation + PDF export

## v1.1 — 2026-07-14

- Security & robustness hardening pass
- Added syllabus file upload, DOCX export, code execution, bulk generation resilience
- UI/UX redesign: engineering-paper design system and theme
- Added section-selection checkboxes with a dynamic prompt schema
- Added Branding panel with per-page logo on PDF + DOCX exports
- Added roll no. / enrolment no. in the footer of every page
- Renamed the "SET: 0N" banner to "Practical - N"
- Restored cross-platform custom cursor; animated hero logo with ambient glow
- Removed all blue — coral accent + graphite secondary
- Fixed background texture past the fold; enlarged branding logo in exports
- Rebranded footer and pointed Connect links at the real inbox
- Published labdraft.in everywhere; dropped the retired labdraft.app domain
- Fixed immutable cache headers breaking HMR in dev

## v1.2 — 2026-07-15 → 2026-07-16

- Added middleware and Vercel Analytics
- Added certificate + index front matter and an institution field
- Stage 1 housekeeping: icons, input caps, byte-accurate body limit, dependency bumps
- Stage 2 security hardening: distributed rate limits, zip-bomb caps, ReDoS fix,
  spend guard, CSP
- Stage 3: migrated AI transport (later returned to Groq — see Notes)
- Stage 4: PDF double borders + 5-column Index redesign
- Fixed PDF upload API mismatch and download-button race/loading-state bugs
- Improved error messages, PDF formatting, and hero logo

## v1.3 — 2026-07-17 → 2026-07-18

- Improved Code Studio and general UI
- Premium theme transition: circular reveal from the toggle
- General Practical Lab — baseline
- UI/UX polish pass: fluid motion, three-product homepage, deep-linked labs

## v1.4 — 2026-07-22

- Environment-aware terminal output (Linux/Kali step transcripts)
- General Lab bulk mode
- Fixed multi-aim parsing
- Gated deep-links to the Single/Multiple step
- WebKit theme-toggle fallback; teal General Lab theme
- Auto-generated tool-skin screenshots (client-side canvas skins for terminal, nmap,
  jadx, wireshark, metasploit, burp) + Sunset accent theme

## v1.0.5 — 2026-07-23 — Unified premium design system

- Added `docs/` — FEATURES, CHANGELOG, BUGS, KNOWN_ISSUES, ROADMAP, ARCHITECTURE
- Restyled the General Practical Lab accent from candy rose to sunset plum,
  completing the amber → coral → plum section progression
- Figure generation now works in every environment, not just Kali/Linux: the AI decides
  whether a figure helps and which section it belongs under
- Added four figure kinds — VS Code editor window, program-output console, ruled
  observation table, and labelled SVG diagram
- General Practical Lab sections can now carry generated tables and diagrams
- Model-authored SVG is sanitized (scripts, event handlers and external refs stripped)
  before it is ever mounted
- Replaced every `mailto:` link with a Gmail web-compose link opening in a new tab, so
  contact/feedback works on machines with no desktop mail client
- Centralized all contact URLs in `lib/contact.ts`
- Redesigned the General Practical workflow with its own blueprint/lab identity
  (burnt-orange accent, drafting-sheet cards, flask badge, measuring focus animation,
  science line-art decoration) — scoped so the Programming Lab is untouched
- Custom execution path is now embedded inside every terminal prompt
  (`PS C:\Projects\Python> python practical1.py`) instead of printed as a separate
  block above the output; removed the old execution-path chip
- Added an "Include Code & Output Screenshots" toggle beside the download buttons
  (default ON); off removes figures and placeholders from PDF/DOCX and the preview
- Figure selection is now program-type aware: one figure matched to the program
  (console / GUI / plot) instead of stacked screenshots on simple practicals
- Added a `gui` figure kind with real Tkinter / PyGame / matplotlib window chrome
- Raised the SVG quality floor: conventional circuit, flowchart, apparatus and plot
  symbols with mandatory labels, replacing generic placeholder shapes
- DOCX exports now honour the custom execution path
- Phase 0.1 AI Gateway: extracted the inline Groq SDK call into a `GroqProvider` behind a
  new `AiProvider` contract, added an AI Gateway for provider routing and structured
  per-call logging (provider, model, latency, token usage, success/failure), and reduced
  `lib/ai/client.ts` to a facade owning retry policy and deadline budgeting. Provider
  errors are now normalized (timeout / rate_limit / permanent / transient) so retry logic
  is provider-agnostic. `groq-sdk` is imported in exactly one file. No behaviour, prompt,
  API-route, response-format or environment-variable changes; all existing tests pass
  unmodified.
- Phase 1 backend stability: fixed a Code Studio re-entrancy gap (fast double-click/tap
  could fire two Groq requests for one click), gave `generateCompletion` real
  exponential/Retry-After-aware backoff for 429s and fail-fast handling for
  non-retryable 4xx, and added the same 429 retry bulk generation already had to the
  single-practical and single-general-practical flows
- Phase 2 design system unification: swapped accents so Programming Lab (and the
  site-wide default) is now Orange/Copper and General Practical is terracotta rust —
  the two identities are unchanged in *kind*, just which workflow owns which hue.
  Code Studio's accent became a cool cyan/blue ("Modern IDE" identity), replacing
  amber. Renamed the underlying `data-accent` values (`amber`→`cyan`, `rose`→`rust`)
  for clarity. Gave shared surfaces (cards/panels/modals) a touch more resting
  elevation, and added a subtle top hairline + accent glow behind the homepage's
  final CTA. No layout, generation logic, or prompt changes.

- Production AI Gateway: integrated Gemini, OpenRouter and NVIDIA alongside Groq behind
  one provider contract, with automatic failover (Groq → Gemini → OpenRouter → NVIDIA),
  per-provider health cooldowns with automatic recovery, startup environment validation
  that warns instead of throwing, a single `lib/ai/config.ts` controlling priority /
  models / retries / timeouts / task routing, and structured per-attempt logging that
  never records prompts and redacts anything key-shaped. No new dependencies, no route,
  UI, prompt or response-schema changes.

- AI resilience under load: per-provider attempt timeouts so one slow backend can no
  longer eat the request deadline (the cause of truncated manuals), a lowered failover
  budget gate, priority reordered to groq -> nvidia -> gemini -> openrouter
  (AI_PROVIDER_ORDER overridable), daily-quota 429s parked far longer than burst 429s,
  malformed output cooling the offending provider instead of burning a second slow
  retry on it, bulk work-splitting across providers' separate quotas, and a friendly
  503 "all models at capacity" state instead of a raw 502/504.

## v1.0.5 — 2026-07-24

Design system unification (Phase 2 continued) across Programming Lab, General
Practical, and Code Studio, plus a small feature/UX pass. No business logic, AI
gateway, generation pipeline, prompting, PDF generation, routing, or database changes.

- Universalized General Practical's "drafting sheet" card treatment (corner radius,
  accent-tinted border, top hairline, corner registration tick) across all three
  modules — each keeps its own accent (copper / rust / cyan) instead of a shared color
- Universalized the input/select "measuring underline" focus animation and the
  result-section left accent border the same way, replacing a hardcoded per-component
  shadow with one shared `.lab-result-card` class
- Added an engineering-themed decorative illustration (circuit/chip/gear line art) to
  Programming Lab's hero cards, matching General Practical's existing flask/molecule
  decoration
- Replaced Programming Lab's bulk-form single/stack toggle with the shared `FluidTabs`
  control (sliding indicator, arrow-key radiogroup) it was missing
- Deduplicated the enabled/disabled toggle-chip styling shared by the Execution Path,
  Program Inputs, and Section Picker fields into one helper
- Added an optional "Additional instructions for the AI" field to every generation
  form (Programming Lab single + bulk, General Practical bulk, Code Studio) — General
  Practical's single form already had it; it's now consistent everywhere. Bounded
  server-side to tone/detail/style only, same data-not-instructions handling as every
  other field, and never able to override the response schema or requested sections
- Added a second "Close" button at the bottom of the Branding panel

## Post-v1.0.5 — landing-page polish (ships with v1.0.6)

Landing-page experience upgrade, a small brand/color pass, and a generation
rule change. Unreleased — sits on top of v1.0.5 pending the next tag. No
backend, API, AI gateway, routing, generation-pipeline, or database changes
except the generation-rule item explicitly called out below.

### Landing page

- New homepage section: a "Trusted by college students" wordmark marquee
  directly below the hero (`components/TrustSection.tsx`). Three continuous
  rows of plain typographic university wordmarks — no logos, no pills, no
  badges — with a globally diverse list (six continents; Indian entries
  restricted to IITs/IISc/BITS Pilani/NITs/IIITs; no Ivy-League-only bias),
  a small disclaimer that the names don't imply official partnerships, and
  a de-pilled capability line ("AI Powered · 10+ Languages · Multiple AI
  Providers · Professional PDFs · Fast Generation"). Reuses the existing
  `.tech-marquee-viewport`/`.tech-marquee-track` mechanism verbatim; only the
  item style is new (`.marquee-wordmark`, monochrome, no accent tint).
- Hero product cards rebuilt as illustrated product showcases
  (`components/HeroProductCard.tsx`, `components/HeroCardIllustrations.tsx`).
  Each card now has a full-width 4:3 stage panel with a layered SVG
  illustration (shared background graph motif + a per-card floating pane —
  editor/shelf/terminal — + the existing product motif in the foreground +
  drifting particles + a CSS-blurred shadow), driven by a card-scoped
  `pointermove`/lerp loop that writes `translate3d` to every `[data-depth]`
  layer inside the stage and `--lx`/`--ly` custom properties consumed by a
  radial-gradient lighting sweep. The card itself is inert
  (`.card-ld-static` still suppresses lift/scale); only the illustration
  reacts. Card grid moved out of the hero's two-column flex row into its own
  full-width row below so each card is genuinely showcase-sized (~325px).
- New signature section between the hero and the trust section: an
  oversized, low-opacity "LABDRAFT" wordmark with a CAD/Figma-style
  blueprint annotation overlay (`components/WordmarkBlueprint.tsx`). Dashed
  bounding rect, corner handles, two crosshair registration marks (reusing
  `PageBackground`'s existing construction for visual continuity), a
  horizontal dimension line labelled with the wordmark's *real* measured
  width in px, and two thin diagonal connector lines that self-draw as the
  section scrolls into view. Overlay pieces have small `data-depth` values
  and shift slightly on `pointermove`; the wordmark itself stays static. All
  wiring gated behind one `IntersectionObserver` (`rootMargin: 200px`) so
  scroll/pointer listeners only attach while the section is in/near the
  viewport, plus a fully static reduced-motion branch and a
  `(pointer: coarse)` skip for touch. Measurement is re-run on resize and on
  `document.fonts.ready` so the overlay stays aligned after the font swap.
- `PageBackground` — added a small homepage-only particle/connection-node
  layer on the existing pointer-parallax loop (rides the same `data-depth`
  mechanism for free, no additional JS).
- Trust badges de-pilled and rendered as one plain text line (no `.tech-pill`
  chips).

### Brand and color

- Brand glow: `.hero-logo-glow` and the logo drop-shadow halo now read pure
  `--ld-accent` (previously mixed with `--ld-warm`), so the halo reads as
  the site's primary brand color everywhere the accent is scoped. Softer
  opacity stops (0.48 / 0.20) keep it from competing with the mark itself.
- Code Studio accent updated to `#829B82` (a muted sage green) — reference
  value used in dark mode; light mode uses a darkened variant (`#647864`)
  of the same hue to clear WCAG AA contrast against the paper background,
  matching this codebase's existing per-theme lightness pattern (see
  `[data-accent="rust"]`). Applies automatically to every Code Studio
  surface — buttons, borders, focus rings, hover accents, decorative
  elements, progress indicators — since every consumer already reads
  `--ld-accent`/`--ld-warm`/`--ld-on-accent` dynamically; zero component
  edits needed. Internal `data-accent="cyan"` identifier kept as-is
  (renaming it would ripple outside this pass's scope).

### Generation rule change (behaviour change)

- Generated code inside Programming Lab, Code Studio, and every exported
  PDF/DOCX must not contain comments — no `//`, no `/* */`, no `#`, no
  `<!-- -->`, no docstrings-as-documentation. Explanations belong in the
  theory/algorithm sections, never inside the code block. Preserved
  exceptions: shebang lines and C-family preprocessor directives
  (`#include`/`#define`/etc.), which are syntactically required rather than
  explanatory.
- Enforced two ways: (1) both AI prompts (`app/api/generate/route.ts` and
  `app/api/code-studio/route.ts`) now explicitly forbid comments in the
  `code` field — the primary defence; (2) `lib/codeFormat.ts` now runs a
  `stripComments()` pass inside the existing `normalizeCodeBlock()`
  boundary every response already passed through before reaching the
  screen/PDF/DOCX, so stripping happens regardless of which AI provider
  produced the response. String-aware — comment-shaped substrings inside
  string literals (URLs, HTML strings shown in program output, `"Room #101"`)
  are left alone. 11 new tests, 4 pre-existing tests updated to match the
  new contract (whole suite: 373 passing).

## v1.0.6 — 2026-07-24 — Product Experience Update

UX, navigation, discoverability, developer experience, a brand-color refinement
and a public changelog. No change to the AI Gateway's architecture, no prompt
changes, no redesign — every new surface is built from the existing design
tokens and component classes.

### Hero (above the fold)

- Rebalanced the homepage hero so all three product cards are **fully** visible
  — measured at 1280×800, 1366×768 and 1440×900 (previously the cards were cut
  off on every one of them). The section now sizes to `100svh` minus the navbar
  and distributes that space deliberately rather than centring a too-tall stack
  and adding 128px of bottom padding. At 1280×700 it degrades gracefully:
  illustration and card title stay above the fold.
- Re-tuned the hero type scale (brand 96→78px cap, tagline 54→42px cap) and the
  vertical rhythm between kicker → headline → description → cards. The headline
  still lands first and hardest; nothing was uniformly shrunk.
- Hero card illustration stage is now 16:9 rather than 4:3, with
  `preserveAspectRatio="xMidYMid slice"` so the art fills the shorter stage
  instead of letterboxing. Card padding 24→20px.
- Fixed a latent layout bug found while measuring: as a column flex item the
  illustration stage's automatic minimum size (the SVG's intrinsic height) was
  silently overriding its `aspect-ratio`. `min-h-0` restores it.

### General Practical expansion

- Three new categories, 35 new subjects, all with tailored section guidance:
  - **Life Sciences** — Biology, Botany, Zoology, Microbiology, Biotechnology,
    Biochemistry, Genetics, Molecular Biology, Human Anatomy, Human Physiology,
    Plant Physiology, Ecology, Immunology, Bioinformatics.
  - **Earth & Applied Sciences** — Geology, Geography, Soil Science,
    Agricultural Science, Horticulture, Food Science, Food Technology,
    Nutrition & Dietetics, Dairy Science, Fisheries Science, Forestry,
    Meteorology.
  - **Health & Pharmaceutical Sciences** — Pharmacology, Pharmaceutics,
    Pharmaceutical Chemistry, Pharmacognosy, Pathology, Medical Laboratory
    Technology, Nursing, Biomedical Instrumentation, Public Health.
- Added Applied Physics, Applied Chemistry and Material Science to the existing
  Science & Engineering category. Both pre-existing categories keep their ids
  and subjects, so a saved bulk draft still resolves.
- Wet-lab subjects get wet-lab section lists ("Materials Required",
  "Media/Reagents", "Diagram Description") instead of the engineering
  "Apparatus"/"Calculations" shape.
- Category picker moved from a segmented control to the existing `GlassSelect`:
  five categories no longer fit in a pill switcher.

### Global search (Ctrl/Cmd + K)

- Command palette in the navbar, keyboard-first: arrow keys, Home/End, Enter,
  Escape, fuzzy matching, recent searches, popular queries.
- Searches every language, technology, category and subject — the index is
  *derived* from the same lists the selectors render from, so adding a subject
  makes it searchable with no further edit (~180 entries).
- **Results pre-select everything.** Each result's href carries the full
  selection, and the destination page reads it back: "Python (Single
  Practical)" opens the Programming Lab with Single and Python already chosen;
  "Biology (Multiple Practicals)" opens the General bulk form with Life
  Sciences + Biology chosen and the one-by-one editor ready; "Python" under
  Code Studio opens with Python selected. Nothing to re-pick.
- Ranking is tiered by intent: a product's own row wins when its name is typed,
  and a shared name lists the generator that owns it before its Code Studio
  namesake.
- Unknown or malformed params are dropped rather than applied, so a
  hand-edited URL can only degrade to the normal flow.
- The palette is a lazily-imported chunk (`ssr: false`) — a visitor who never
  searches does not download the index, the matcher or the dialog.
- Footer product links now use the same deep links.

### Developer dashboard (`/dev`)

- Provider health per provider: status, current model, average and last
  latency, success/failure rate, request count, cooldown remaining, last error
  (redacted), last request time.
- Today's request metrics: requests, tokens, fallbacks, retries, average
  generation time, average PDF build time.
- Provider usage distribution and a live feed of the last 40 attempts
  (request id, task, provider, model, latency, fallback depth, status, time).
- Gated by `DEV_DASHBOARD_TOKEN` (≥16 chars). Unset — the default — means the
  page and `/api/dev/metrics` answer **404**, exactly like an unknown route; a
  wrong token gets the same 404, compared in constant time. The token is sent
  as a header and held in `sessionStorage`, never in a URL. `/dev` is
  `noindex` and disallowed in robots.txt.
- Prompts, completions and API keys cannot appear: `lib/ai/metrics.ts` has
  nowhere to put them, and provider error text is redacted through the same
  `sanitizeMessage` the logs use.
- `lib/ai/metrics.ts` is a pure observer — the gateway records into it and
  never reads back, so routing, failover, health and retries behave
  identically with it removed.

### Generation progress

- One reusable `GenerationProgress` component with per-stage bars, shared by
  Programming Lab, General Practical, Code Studio and the PDF export buttons.
  Replaces `GenerationProgressPanel` + `useGenerationStages`.
- Stage lists are per-preset (`lib/generation-stages.ts`) so each generator
  narrates its real work — no "Generating Algorithm" on a chemistry practical.
- Still honest about what the app can observe: there is no server progress
  channel, so the sequence advances through the cheap stages, then *waits* at
  the network-bound stage (capped at 92%, never 100%) until the response
  genuinely arrives.
- Export progress advances at the two boundaries a synchronous jsPDF build can
  actually expose, rather than animating over a blocked main thread.
- Bars fill via `transform: scaleX()` on a composited layer, so a filling bar
  costs no layout even while a PDF build occupies the main thread.

### UX polish

- Search occupies the navbar's centre slot on desktop and collapses to an icon
  beside the burger on mobile — one instance, not one per breakpoint (two would
  each own the Ctrl+K listener and open two stacked palettes).
- Escape now closes the mobile menu from anywhere; the burger gained
  `aria-controls`.
- One concise `aria-live` announcement per progress panel instead of eight
  bars re-announcing on every tick.
- Footer "Product" links now point at real, pre-selected destinations
  (Programming Lab / General Practical / Code Studio / Bulk Generation).

### Brand polish

- Shifted the primary accent from the bright orange-copper (`#B85A18`, ~77%
  saturation) to a deeper, less-saturated **burnished copper** (`#9E5228`
  light / `#D68A50` dark) — same hue family, richer and calmer, "warm
  engineering metal" rather than bright orange. Darker in light mode, so white
  label text gains contrast (5.7:1, up from 4.65:1); the dark twin stays a
  legible 6.8:1 on the night-lab background.
- One token change reaches everything: buttons, active states, borders, focus
  rings, hero accents and the logo glow all read `--ld-accent`/`--ld-warm`/
  `--ld-glow-c`, so nothing was touched per-component. The rust (General
  Practical) and cyan (Code Studio) product scopes are deliberately unchanged.
- Logo glow deepened with a gentler, longer radial falloff (0.42 → 0.18 →
  transparent at 78%) for a soft burnished halo rather than a bright ring.
- Updated the hardcoded fallback copper in the top-level error boundary and the
  brand-color reference in `docs/FEATURES.md`.

### Changelog & roadmap (`/changelog`)

- New public page: a release timeline plus a three-column roadmap (Completed /
  In Progress / Planned) with status badges, in the editorial register of
  Linear/Vercel/Raycast release notes. Minimal, technical, timeline-based; the
  only motion is the shared RevealOnScroll fade-up.
- Entirely **data-driven**: the page maps over `RELEASES` and `ROADMAP` in
  `lib/release-notes.ts` and hardcodes no entry. Adding a release or moving a
  roadmap item is a one-file edit; the current release is badged by matching
  `APP_VERSION`, so it can't drift.
- Wired into the footer (Legal column), the sitemap, and global search.

### Tests

- 80 new tests (455 total, all passing): search ranking and href round-trips,
  deep-link parsing defences, the expanded subject catalogue's invariants,
  stage presets and projection, dashboard token gating and metrics
  aggregation/redaction, and the release-notes data invariants.

## Notes

- The Stage 3 commit migrated AI transport to NVIDIA/DeepSeek, but the current
  implementation (`lib/ai/client.ts`) uses Groq with `llama-3.3-70b-versatile`.
  The migration was evidently reverted in a later commit. **Needs Verification.**
