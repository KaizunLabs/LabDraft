# LabDraft — Features

Status legend: ✅ Working · 🟡 Partial · 🔴 Broken · ❓ Needs Verification

---

## Programming Lab Manual Generation (Single)

Generates a complete practical write-up (aim, theory, algorithm, code, output,
conclusion) from a subject + aim + language, via Groq-served Llama.
Users pick which sections to include; the prompt schema is built from that selection.
Generated `code` is guaranteed comment-free at the API boundary — see the
"Comment-Free Generated Code" feature below for how that's enforced.

Status: ✅ Working

Files involved:
- `app/api/generate/route.ts`
- `app/practical/page.tsx`, `components/PracticalSingleForm.tsx`
- `hooks/useSinglePracticalForm.ts`, `hooks/useGenerationStages.ts`
- `lib/ai/client.ts`, `lib/ai-types.ts`, `lib/codeFormat.ts`

Dependencies:
- `GROQ_API_KEY`, `groq-sdk`

Last Updated: 2026-07-22

---

## Bulk Practical Generation

Generates many practicals in one session, with three input methods: paste a list,
upload a syllabus file, or enter them one by one. Failures are isolated per practical
and retryable without losing the rest.

Status: ✅ Working

Files involved:
- `components/PracticalBulkForm.tsx`, `PracticalBulkMethodPicker.tsx`,
  `PracticalBulkPasteEditor.tsx`, `PracticalBulkUploadEditor.tsx`, `PracticalBulkOneByOneEditor.tsx`
- `hooks/useBulkPracticalGeneration.ts`
- `app/api/parse-practicals/route.ts`, `app/api/parse-file/route.ts`

Dependencies:
- `/api/generate`, parse routes, `MAX_BULK_PRACTICALS` cap

Last Updated: 2026-07-22

---

## General Practical Lab (Non-Programming)

Second generator for non-programming subjects (science, engineering, commerce, etc.).
Category → subject → per-subject section guidance drives a `{sections:[{title,content}]}`
response. Supports both single and bulk modes. Sections the model judges worth
illustrating carry a generated observation table or labelled diagram.

Five categories as of v1.0.6 — Science & Engineering, Computer Engineering, Life
Sciences, Earth & Applied Sciences, Health & Pharmaceutical Sciences — covering
~60 university lab subjects. Section guidance is shaped per subject rather than
per category: wet-lab subjects lead with "Materials Required" / "Media/Reagents"
where engineering subjects use "Apparatus" / "Calculations". The category picker
is a `GlassSelect` (five categories no longer fit a segmented control).

Status: ✅ Working

Files involved:
- `lib/general-practical.ts`, `app/api/generate-general/route.ts`
- `components/GeneralPracticalForm.tsx`, `GeneralBulkForm.tsx`, `GeneralResultSections.tsx`
- `hooks/useGeneralPracticalForm.ts`, `hooks/useBulkGeneralPracticalGeneration.ts`

Dependencies:
- `GROQ_API_KEY`

Last Updated: 2026-07-24

---

## Environment-Aware Terminal Output

When the environment resolves to Linux/Kali, the Output section becomes an ordered
`steps[]` transcript (command → observation) rendered as a dark terminal block instead
of a single flat output string. "auto" infers from language/subject keywords.

Status: ✅ Working

Files involved:
- `lib/ai-types.ts` (`resolveEffectiveEnvironment`, `isTerminalEnvironment`, `TerminalStep`)
- `app/api/generate/route.ts` (`STEPS_SCHEMA_HINT`, `parseTerminalSteps`)
- `components/EnvironmentField.tsx`, `components/ResultSections.tsx`

Dependencies:
- none beyond the generate route

Last Updated: 2026-07-22

---

## Auto-Generated Tool-Skin Screenshots

For terminal steps, the model returns tool-native structured data (terminal, nmap, jadx,
wireshark, metasploit, burp) which is drawn client-side to a canvas as a faithful replica
of that tool's window, and embedded in exports. Users can also upload their own screenshot.

Status: ✅ Working

Files involved:
- `lib/screenshots/spec.ts`, `lib/screenshots/render.ts`, `lib/screenshots/skins/*.ts`
- `lib/screenshots.ts`, `components/ScreenshotSlot.tsx`, `hooks/useScreenshotMap.ts`

Dependencies:
- Browser canvas API (client-only). Screenshots are session-only, never persisted.

Last Updated: 2026-07-22

---

## Include Code & Output Screenshots Toggle

Checkbox beside the PDF/DOCX download buttons, on by default. Off strips every
generated figure and per-step screenshot slot from the preview and both exports,
leaving Code and Output as plain text; the rest of the document is unchanged.

Status: ✅ Working

Files involved:
- `components/ScreenshotToggle.tsx`, `lib/screenshots.ts` (`stripFigures`)
- `hooks/useScreenshotMap.ts`, `components/PracticalSingleForm.tsx`, `PracticalBulkForm.tsx`

Dependencies:
- none

Last Updated: 2026-07-23

---

## Custom Execution Path (Embedded)

The user's execution path becomes the working directory inside every generated
terminal prompt — `PS C:\Projects\Python> python practical1.py` — across the
on-screen preview, PDF and DOCX, for every supported language. Replaces the older
separate path chip drawn above the output.

Status: ✅ Working

Files involved:
- `lib/terminalPrompt.ts` (`windowsPrompt`, `normalizeCwd`, `runCommandForPractical`)
- `lib/labManualPdf.ts`, `lib/labManualDocx.ts`, `components/ResultSections.tsx`
- `components/ExecutionPathField.tsx`

Dependencies:
- none

Last Updated: 2026-07-23

---

## General Practical Visual Identity

The General Practical workflow has its own blueprint/lab look: terracotta rust accent
(`[data-accent="rust"]`, swapped with Programming Lab's copper in Phase 2 — see Design
System Accents below), engineering-grid field, drafting-sheet cards with a top accent
rule and registration tick, flask-shaped mode badge, a measuring underline focus
animation, and science line-art decoration. Entirely scoped under `[data-lab="general"]`.

Status: ✅ Working

Files involved:
- `app/globals.css` (`.lab-blueprint`, `[data-lab="general"]` rules)
- `app/practical/page.tsx`, `components/LabDecoration.tsx`
- `components/GeneralPracticalForm.tsx`, `GeneralBulkForm.tsx`, `GeneralResultSections.tsx`

Dependencies:
- none

Last Updated: 2026-07-23

---

## Design System Accents & Depth (Phase 2)

Each of the three generators carries its own accent within `app/globals.css`'s
`[data-accent="..."]` system: Programming Lab uses the site-wide default (Orange/
burnished Copper, `#9E5228` light / `#D68A50` dark — also the homepage/legal-page default, since
Programming Lab never sets its own scope), General Practical uses terracotta rust
(`#b34d34` / `#e08a6d`), and Code Studio uses a muted sage green "Modern IDE" identity
(`#647864` light / `#829B82` dark) — the one accent whose on-fill text color flips
between themes, since the dark variant is too bright for white text. Shared surfaces
(cards, panels, modals) carry a touch more resting elevation site-wide, and the
homepage's final CTA section has a subtle top hairline and accent glow.

Status: ✅ Working

Files involved:
- `app/globals.css` (`:root`/`[data-theme="dark"]` accent tokens, `[data-accent="rust"]`,
  `[data-accent="cyan"]`, `.card-ld` shadow, `.home-cta-glass`)
- `app/practical/page.tsx`, `app/code-studio/page.tsx` (`data-accent` attribute values)
- `app/global-error.tsx` (hardcoded brand hex kept in sync — this page can't rely on
  CSS custom properties resolving during a top-level crash)
- `components/HomePageContent.tsx`

Dependencies:
- none

Last Updated: 2026-07-23

---

## AI-Placed Figures (All Environments)

Extends generated figures beyond linux/kali terminal practicals. The model decides
whether a figure helps and which section it belongs under, then emits structured data
for one of five new kinds: a VS Code editor window, a program-output console, a ruled
observation table, a labelled SVG diagram, or a GUI window (Tkinter/PyGame/matplotlib).
Figure choice is program-type aware — a simple console practical gets one console
figure, a plotting practical gets a matplotlib window — rather than stacked screenshots. Rendered through the same
skin → html2canvas → PNG pipeline and embedded in PDF/DOCX; each slot is replaceable
with a real capture or removable.

Status: ✅ Working

Files involved:
- `lib/ai-types.ts` (`PracticalFigure`, widened `ScreenshotSpec`)
- `lib/screenshots/spec.ts` (`parseFigures`, `sanitizeDiagramSvg`)
- `lib/screenshots/skins/vscode.ts`, `lib/screenshots/skins/figure.ts` (table/diagram/gui)
- `components/GeneratedFigures.tsx`, `hooks/useAutoFigures.ts`
- `app/api/generate/route.ts`, `app/api/generate-general/route.ts`
- `lib/labManualPdf.ts`, `lib/labManualDocx.ts`

Dependencies:
- `html2canvas`; model-authored SVG is sanitized before it is ever mounted

Last Updated: 2026-07-23

---

## AI Gateway (Multi-Provider, Production)

Every model call in the app flows through one gateway; no route, hook or component
touches a provider. Four providers are integrated behind a single contract, with
automatic failover in priority order: **Groq → Gemini → OpenRouter → NVIDIA**.
Unconfigured providers (no API key) are disabled automatically and the app still
boots. Health tracking parks a failing provider in a cooldown and recovers it
automatically. Adding a provider is a config entry plus one small file.

Status: ✅ Working (Groq, OpenRouter, NVIDIA live-verified; Gemini integration
verified, but its key's free-tier quota is currently exhausted — see KNOWN_ISSUES)

Files involved:
- `lib/ai/config.ts` — single source of truth: priority, models, retries, timeouts,
  health thresholds, task routing
- `lib/ai/types.ts` — `AiProvider` contract + normalized `ProviderFailure` taxonomy
- `lib/ai/registry.ts` / `registry-store.ts` — self-registration, per-task chains
- `lib/ai/health.ts` — success/failure counters, consecutive failures, cooldowns
- `lib/ai/gateway.ts` — routing, failover, structured logging
- `lib/ai/env.ts`, `instrumentation.ts` — startup validation (warns, never throws)
- `lib/ai/providers/` — `base.ts`, `openai-compatible.ts`, `groq.ts`, `gemini.ts`,
  `openrouter.ts`, `nvidia.ts`
- `lib/ai/client.ts` — retry policy + deadline budgeting (public API unchanged)

Dependencies:
- `GROQ_API_KEY` and/or `GEMINI_API_KEY` / `OPENROUTER_API_KEY` / `NVIDIA_API_KEY`
- No new npm dependencies — three providers use `fetch`

Last Updated: 2026-07-23

---

## PDF Export

Client-side jsPDF export of a practical or a full lab manual: double-bordered pages,
optional certificate page, optional 5-column index, per-page logo and roll number footer,
embedded screenshots.

Status: ✅ Working

Files involved:
- `lib/labManualPdf.ts`, `components/DownloadPdfButton.tsx`, `DownloadGeneralPdfButton.tsx`,
  `DownloadCombinedLabManualButton.tsx`

Dependencies:
- `jspdf`

Last Updated: 2026-07-22

---

## DOCX Export

Word export of the same content via the `docx` library, including branding logo and
images. Front-matter toggles (certificate/index) are PDF-only for now.

Status: 🟡 Partial — no certificate/index front matter in DOCX

Files involved:
- `lib/labManualDocx.ts`, `lib/downloadDocx.ts`
- `components/DownloadDocxButton.tsx`, `DownloadGeneralDocxButton.tsx`

Dependencies:
- `docx`

Last Updated: 2026-07-22

---

## Branding Panel

Per-document branding stored in localStorage: institution name, roll/enrolment number,
uploaded logo (validated, downscaled, re-encoded as a data URL), and front-matter toggles.

Status: ✅ Working

Files involved:
- `lib/branding.ts`, `components/BrandingContext.tsx`, `BrandingModal.tsx`, `BrandingButton.tsx`

Dependencies:
- localStorage; 2 MB source logo cap

Last Updated: 2026-07-22

---

## Section Selection

Checkboxes choose which sections to generate; the AI response schema is built from that
selection, so unselected sections are never requested. Preferences persist locally.

Status: ✅ Working

Files involved:
- `components/SectionPicker.tsx`, `lib/sectionPrefs.ts`, `lib/ai-types.ts` (`SECTION_TO_FIELD`)

Dependencies:
- localStorage

Last Updated: 2026-07-22

---

## Code Studio

Standalone tool with two modes: **Generate** (prompt → code + expected output) and
**Simulate** (paste code → run it). Supports a single technology or a multi-technology
stack, optional stdin program inputs, a fake execution path label, and a VS Code–style
window chrome that can be captured as an image with html2canvas. Generate-mode `code`
output is guaranteed comment-free at the API boundary — see the "Comment-Free
Generated Code" feature below. Visual identity uses a muted sage-green accent
(`#647864` light / `#829B82` dark) via the `[data-accent="cyan"]` scope.

Status: ✅ Working

Files involved:
- `app/code-studio/page.tsx`, `app/api/code-studio/route.ts`
- `components/VsCodeChrome.tsx`, `TechSelect.tsx`, `TechMultiSelect.tsx`, `ExecutionPathField.tsx`
- `lib/technologies.ts`, `lib/piston.ts`

Dependencies:
- `html2canvas`; `PISTON_URL` for real execution

Last Updated: 2026-07-22

---

## Real Code Execution (Piston Sandbox)

Simulate mode runs code in a Piston sandbox when `PISTON_URL` is configured (Python, C,
C++, Java, Bash). Without it, output falls back to AI simulation, clearly labeled.

Status: 🟡 Partial — disabled by default; public emkc.org endpoint is whitelist-only

Files involved:
- `lib/piston.ts`, `app/api/code-studio/route.ts`

Dependencies:
- `PISTON_URL`, optional `PISTON_API_KEY`

Last Updated: 2026-07-22

---

## Syllabus File Upload & Parsing

Uploads a syllabus (PDF/DOCX/XLSX/ZIP/text), extracts its text server-side, and AI-parses
it into a list of practicals for bulk generation. Size and zip-bomb caps enforced.

Status: ✅ Working

Files involved:
- `lib/file-extractor.ts`, `app/api/parse-file/route.ts`
- `lib/parse-practicals-prompt.ts`, `lib/parse-practicals-payload.ts`

Dependencies:
- `pdf-parse`, `mammoth`, `exceljs`, `adm-zip`

Last Updated: 2026-07-22

---

## API Security & Abuse Control

Shared preflight for every AI route: IP rate limiting (10/min, 150/hr), 3-concurrent cap,
3-second duplicate-payload suppression, 200 KB body cap, global daily AI request budget,
and strict input validation. Backed by Redis when configured, in-memory otherwise.

Status: 🟡 Partial — in-memory only unless Upstash/KV env vars are set

Files involved:
- `lib/api-security.ts`, `lib/rate-limit-store.ts`, `lib/deadline.ts`, `lib/timing.ts`

Dependencies:
- optional `UPSTASH_REDIS_REST_URL`/`TOKEN` or Vercel KV; `AI_DAILY_REQUEST_BUDGET`

Last Updated: 2026-07-22

---

## Theming & Motion

Light/dark toggle with a circular-reveal transition from the toggle button (WebKit
fallback included), per-page accent themes (teal for General Lab, sunset accent), animated
background texture, custom cursor, fluid tabs, and scroll reveals.

Status: ✅ Working

Files involved:
- `components/ThemeToggle.tsx`, `PageBackground.tsx`, `CustomCursor.tsx`, `FluidTabs.tsx`,
  `RevealOnScroll.tsx`, `app/globals.css`, `tailwind.config.ts`

Dependencies:
- none

Last Updated: 2026-07-22

---

## Guided Practical Stepper

Two-step entry flow: choose lab type (Programming / General), then Single vs Multiple.
Homepage CTAs deep-link the lab type via `/practical?type=...`, pre-selecting step 1 only.
A welcome modal introduces the flow.

Status: ✅ Working

Files involved:
- `components/PracticalStepper.tsx`, `LabTypeSelector.tsx`, `ChoiceCard.tsx`,
  `PracticalWelcomeModal.tsx`, `app/practical/page.tsx`

Dependencies:
- none

Last Updated: 2026-07-22

---

## Comment-Free Generated Code

Every AI-generated `code` field — Programming Lab (single + bulk), Code Studio's
Generate mode, and every downstream export (screen, PDF, DOCX) — is guaranteed
comment-free. Explanations belong in the theory/algorithm sections; the code
block itself is production-style, ready to copy and run.

Enforced two ways: (1) both generation prompts (`app/api/generate/route.ts` and
`app/api/code-studio/route.ts`) explicitly instruct the model to emit no
comments in the `code` field — the primary defence; (2) `lib/codeFormat.ts`
runs a string-aware `stripComments()` pass inside the existing
`normalizeCodeBlock()` boundary every response already passed through, so
comments are removed regardless of which AI provider produced the response.
Handles `//`, `/* */`, `#` (Python line comments), `<!-- -->` (HTML), SQL `--`,
and Python docstrings sitting in the module/def/class-header position — while
preserving syntactically required lines (shebangs, C-family preprocessor
directives like `#include`/`#define`) and comment-shaped substrings that are
actually inside string literals (URLs, `"Room #101"`, HTML strings shown as
program output).

Status: ✅ Working

Files involved:
- `lib/codeFormat.ts` (`stripComments`, `stripBlockAndHtmlComments`,
  `normalizeCodeBlock`)
- `app/api/generate/route.ts`, `app/api/code-studio/route.ts` (prompt rules)
- `tests/codeFormat.test.ts` (11 tests for the stripping backstop, plus the
  reformat suite updated to match the new contract)

Last Updated: 2026-07-24

---

## Homepage, SEO & PWA

Three-product homepage (Lab Manual, General Lab, Code Studio) with hero logo animation,
stats, and tech marquee. Sitemap, robots, web manifest and canonical origin driven by
`lib/site-config.ts`.

Status: ✅ Working

Files involved:
- `app/page.tsx`, `components/HomePageContent.tsx`, `HomeHero.tsx`, `StatsSection.tsx`,
  `TechMarquee.tsx`, `app/sitemap.ts`, `app/robots.ts`, `app/manifest.ts`, `lib/site-config.ts`

Dependencies:
- `NEXT_PUBLIC_SITE_URL` (optional override)

Last Updated: 2026-07-22

---

## Landing Page Experience (Interactive Hero, Wordmark, Trust Marquee)

Post-v1.0.5 landing-page upgrade — makes the homepage read as a premium AI product
while keeping every existing pattern (nav, typography, branding, routes, backend).
Three additions and a background-depth tweak, all hand-authored inline SVG + CSS,
no new dependencies, no canvas/WebGL, everything gated behind `prefers-reduced-motion`
and `(pointer: coarse)`.

- **Hero product cards as illustrated showcases** (`HeroProductCard.tsx`,
  `HeroCardIllustrations.tsx`) — each of the three cards now has a full-width 16:9
  stage panel (4:3 until v1.0.6, which shortened it so the cards clear the fold;
  the art is `preserveAspectRatio="xMidYMid slice"` so it fills rather than
  letterboxes, and the stage carries `min-h-0` because a column flex item's
  automatic minimum size would otherwise override its aspect ratio) with layered SVG planes (background graph motif + a floating pane
  per card + the existing product motif in the foreground + drifting particles +
  a CSS-blurred shadow). A card-scoped `pointermove`/lerp loop writes
  `translate3d(x*depth, y*depth, 0)` to every `[data-depth]` layer inside the
  stage and `--lx`/`--ly` custom properties consumed by a radial-gradient lighting
  sweep. Only the illustration reacts — the card chrome itself stays inert
  (`card-ld-static`), only a subtle border tint on hover/focus.
- **"Trusted by college students" section** (`TrustSection.tsx`) — three
  continuous rows of plain typographic university wordmarks (no logos, no pills,
  no badges — the "we don't claim official partnerships" treatment). Globally
  diverse list spanning six continents; Indian entries restricted to
  IITs/IISc/BITS Pilani/NITs/IIITs; no Ivy-League-only bias. Reuses the existing
  marquee mechanism with a new `.marquee-wordmark` item class (monochrome, no
  accent tint). Includes a small disclaimer that names don't imply partnership,
  and a de-pilled capability line ("AI Powered · 10+ Languages · Multiple AI
  Providers · Professional PDFs · Fast Generation").
- **Signature "LABDRAFT" wordmark + CAD/Figma blueprint overlay**
  (`WordmarkBlueprint.tsx`) — an oversized (up to 22rem), low-opacity (6%)
  wordmark between the hero and the trust section. A blueprint annotation
  overlay is measured against the wordmark's *real* rendered bounding box:
  dashed bbox, corner handles, two crosshair registration marks (reusing
  `PageBackground`'s existing motif for continuity), a horizontal dimension line
  labelled with the actual measured pixel width, and two thin diagonal connector
  lines that self-draw via `stroke-dashoffset` as the section scrolls into view.
  Overlay pieces have small `data-depth` values and shift slightly on
  `pointermove`; the wordmark itself never moves. Scroll and pointer listeners
  are gated behind one `IntersectionObserver` (`rootMargin: 200px`) so nothing
  runs while the section is off-screen; reduced-motion takes a static
  fully-drawn fallback branch; touch skips only the pointer wiring.
  Re-measures on resize and on `document.fonts.ready` so the overlay stays
  aligned after Bricolage Grotesque swaps in.
- **Background particle/connection-node layer** (`PageBackground.tsx`, `home`
  variant only) — two small SVG clusters riding the existing pointer-parallax
  loop via `data-depth`, for a touch of ambient depth without adding JS.
- **Brand glow update** — `.hero-logo-glow` and the logo drop-shadow halo now
  read pure `--ld-accent` (previously mixed with `--ld-warm`), so the halo
  reads as the site's primary brand color everywhere the accent is scoped.

Status: ✅ Working

Files involved:
- `components/HomeHero.tsx`, `HomePageContent.tsx` (insertion points)
- `components/HeroProductCard.tsx`, `HeroCardIllustrations.tsx` (illustrated
  cards + parallax hook)
- `components/TrustSection.tsx` (marquee, global list, disclaimer, badges)
- `components/WordmarkBlueprint.tsx` (oversized wordmark + blueprint overlay)
- `components/PageBackground.tsx` (background particle layer)
- `app/globals.css` — new `.hero-card-stage`, `.hero-card-light`,
  `.hero-card-shadow`, `.hero-card-particle` (+ `@keyframes
  hero-card-particle-drift`), `.hero-bg-particle` (+ `@keyframes
  hero-bg-particle-float`), `.marquee-wordmark`, `.wordmark-blueprint-text`
- `components/PracticalIcons.tsx` — new `IconTerminalWindow` (Code Studio card)

Last Updated: 2026-07-24

---

## Local Usage Stats

Counts practicals generated and browser sessions in localStorage/sessionStorage, shown in
the homepage stats section. Not a server-side analytic.

Status: ✅ Working

Files involved:
- `lib/labdraft-stats.ts`, `components/SessionTracker.tsx`, `components/StatsSection.tsx`

Dependencies:
- localStorage / sessionStorage

Last Updated: 2026-07-22

---

## Feedback Page & Email Links

Category-tagged feedback form (Feedback / Bug Report / Feature Request / UI/UX Change)
that opens Gmail's web compose in a new tab with the subject and body prefilled. Every
contact link in the site (footer, privacy, terms) goes through the same builder. No
backend submission — the user still presses Send in Gmail.

Status: 🟡 Partial — no backend record; delivery depends on the user sending from Gmail

Files involved:
- `lib/contact.ts` (`gmailComposeUrl`, `CONTACT_EMAIL`, `EMAIL_LINK_PROPS`)
- `app/feedback/page.tsx`, `components/FeedbackButton.tsx`, `components/SiteFooter.tsx`
- `app/privacy/page.tsx`, `app/terms/page.tsx`

Dependencies:
- Gmail web (`mail.google.com`); opens in a new tab with `noopener noreferrer`

Last Updated: 2026-07-23

---

## Legal Pages & Error Boundaries

Privacy and Terms pages, plus 404, route-level and global error boundaries with friendly
copy.

Status: ✅ Working

Files involved:
- `app/privacy/page.tsx`, `app/terms/page.tsx`, `app/not-found.tsx`, `app/error.tsx`,
  `app/global-error.tsx`, `components/GenerationErrorPanel.tsx`

Dependencies:
- none

Last Updated: 2026-07-22

---

## Dev Cache Middleware

Development-only middleware that clears stale immutable-cached chunks once per dev server
restart, so HMR isn't broken by previously cached assets. No-op in production.

Status: ✅ Working

Files involved:
- `middleware.ts`

Dependencies:
- none

Last Updated: 2026-07-22

---

## Global Search (Command Palette)

Ctrl/Cmd+K (or the navbar trigger) opens a keyboard-first command palette over
every language, technology, category and subject LabDraft supports. Arrow keys /
Home / End / Enter / Escape, fuzzy subsequence matching, recent selections, and
popular queries. The index is *derived* from the same lists the selectors render
from, so adding a subject makes it searchable with no further edit.

Selecting a result navigates **and pre-selects the whole form**: lab type,
single/multiple, and language or category+subject all travel in the href and are
read back by the destination page. Unknown params are dropped rather than
applied. The dialog, index and matcher ship as a lazily-imported chunk, so a
visitor who never searches downloads none of it.

Status: ✅ Working

Files involved:
- `lib/search-index.ts`, `lib/deep-link.ts`, `lib/recent-searches.ts`
- `components/GlobalSearch.tsx`, `components/GlobalSearchDialog.tsx`
- `components/MainNavbar.tsx` (single instance — two would open two palettes)
- `app/practical/page.tsx`, `app/code-studio/page.tsx` (pre-selection)
- `hooks/useSinglePracticalForm.ts`, `useGeneralPracticalForm.ts`,
  `useBulkPracticalGeneration.ts`, `useBulkGeneralPracticalGeneration.ts`
  (optional `initial` argument)

Dependencies:
- none

Last Updated: 2026-07-24

---

## Reusable Generation Progress

One component with a bar per stage, shared by Programming Lab, General
Practical, Code Studio and the PDF export buttons. Stage lists are per-preset so
each generator narrates only the work it actually does.

Honest by construction: with no server progress channel, the sequence advances
through the cheap early stages, waits at the network-bound stage (capped at 92%,
never 100%) until the response genuinely arrives, then completes. Export
progress advances only at the two boundaries a synchronous jsPDF build can
expose. Bars fill with `transform: scaleX()` on a composited layer, so they cost
no layout while a PDF build blocks the main thread.

Status: ✅ Working

Files involved:
- `lib/generation-stages.ts`, `hooks/useGenerationProgress.ts`,
  `hooks/useExportProgress.ts`, `components/GenerationProgress.tsx`
- `components/PracticalSingleForm.tsx`, `GeneralPracticalForm.tsx`,
  `app/code-studio/page.tsx`, `DownloadPdfButton.tsx`,
  `DownloadGeneralPdfButton.tsx`
- Replaces `components/GenerationProgressPanel.tsx` + `hooks/useGenerationStages.ts`

Dependencies:
- none

Last Updated: 2026-07-24

---

## Developer Dashboard (`/dev`)

Operator view of provider health (status, current model, average/last latency,
success and failure rate, cooldown, last error, last request), today's request
metrics (requests, tokens, fallbacks, retries, average generation time, average
client-side PDF build time), provider usage distribution, and a live feed of the
last 40 provider attempts.

Off by default: without `DEV_DASHBOARD_TOKEN` (16+ chars) both the page's API and
the route answer 404, and a wrong token gets the same 404 (constant-time
compare). Token travels in a header, stored in `sessionStorage`. `/dev` is
`noindex` and robots-disallowed. Prompts and API keys cannot appear — the metrics
record type has no field for them and provider error text is redacted.

Status: ✅ Working

Files involved:
- `app/dev/page.tsx`, `app/dev/layout.tsx`, `app/api/dev/metrics/route.ts`
- `lib/dev-auth.ts`, `lib/ai/metrics.ts`, `lib/client-metrics.ts`
- `lib/ai/gateway.ts` (one observer call), `app/robots.ts`

Dependencies:
- `DEV_DASHBOARD_TOKEN` (optional; feature is absent without it)

Last Updated: 2026-07-24
