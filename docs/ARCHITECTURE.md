# LabDraft — Architecture

Last Updated: 2026-07-24

## Tech Stack

- **Framework:** Next.js 14 (App Router), React 18, TypeScript 5
- **Styling:** Tailwind CSS 3 + `app/globals.css` design tokens (engineering-paper design system, light/dark themes)
- **AI providers:** Groq (default) -> Gemini -> OpenRouter -> NVIDIA, behind an AI Gateway
  with automatic failover, health cooldowns and structured logging (`lib/ai/`)
- **Exports:** `jspdf` (PDF), `docx` (DOCX), `html2canvas` (Code Studio image capture)
- **File parsing:** `pdf-parse`, `mammoth` (DOCX), `adm-zip`, `exceljs`
- **Code execution:** Piston sandbox (optional, via `PISTON_URL`)
- **Rate limiting:** in-memory + optional Upstash Redis / Vercel KV REST
- **Analytics:** `@vercel/analytics`
- **Tests:** Vitest (`npm test`)

## Folder Structure

```
app/            App Router pages + API routes
  api/          generate, generate-general, code-studio, parse-file, parse-practicals
  api/dev/      metrics (token-gated; 404 unless DEV_DASHBOARD_TOKEN is set)
  practical/    Lab manual generator (programming + general lab)
  code-studio/  Code generation & output simulation
  dev/          Developer dashboard (provider health, metrics, live requests)
  feedback/ privacy/ terms/   Static pages
  layout.tsx manifest.ts robots.ts sitemap.ts error.tsx not-found.tsx
components/     ~50 client components (forms, steppers, exports, chrome, theming)
hooks/          Form + generation state machines, screenshot map, stage progress
lib/            Domain logic: prompts, validation, security, exports, screenshots
lib/ai/         AI Gateway: config, registry, health, gateway, client
lib/ai/providers/  One adapter per provider (groq, gemini, openrouter, nvidia)
lib/screenshots/skins/   Canvas renderers for terminal/nmap/jadx/wireshark/burp
tests/          Vitest unit tests
public/         Logos, favicons, PWA icons
middleware.ts   Dev-only cache invalidation
```

## Main Components

| Area | Entry point |
|---|---|
| Home | `app/page.tsx` → `components/HomePageContent.tsx`, `HomeHero` (with `HeroProductCard` / `HeroCardIllustrations`), `WordmarkBlueprint`, `TrustSection`, `StatsSection`, `TechMarquee` |
| Practical generator | `app/practical/page.tsx` → `LabTypeSelector`, `PracticalStepper`, single/bulk forms |
| Programming forms | `PracticalSingleForm`, `PracticalBulkForm` (+ paste / upload / one-by-one editors) |
| General lab forms | `GeneralPracticalForm`, `GeneralBulkForm` |
| Results | `ResultSections`, `GeneralResultSections`, `ScreenshotSlot` |
| Exports | `DownloadPdfButton`, `DownloadDocxButton`, `DownloadGeneral*Button`, `DownloadCombinedLabManualButton` |
| Code Studio | `app/code-studio/page.tsx` → `VsCodeChrome`, `TechSelect`, `TechMultiSelect` |
| Branding | `BrandingContext`, `BrandingModal`, `BrandingButton`, `lib/branding.ts` |
| Theming | `ThemeToggle` (circular-reveal transition), `PageBackground`, `CustomCursor` |
| Global search | `MainNavbar` → `GlobalSearch` (trigger + Ctrl/Cmd+K) → lazily-imported `GlobalSearchDialog`; index in `lib/search-index.ts`, recents in `lib/recent-searches.ts` |
| Generation progress | `GenerationProgress` + `hooks/useGenerationProgress` (+ `useExportProgress`), stage presets in `lib/generation-stages.ts` |
| Developer dashboard | `app/dev/page.tsx` → `GET /api/dev/metrics`, guarded by `lib/dev-auth.ts`, data from `lib/ai/metrics.ts` + `getPoolStatus()` |

## AI Pipeline

1. Client form → `lib/validation.ts` (pre-flight) → `lib/api-client.ts` fetch.
2. Route (`app/api/*/route.ts`) runs the security preflight from `lib/api-security.ts`:
   IP extraction → rate limit (10/min, 150/hr) → duplicate-payload suppression (3s)
   → daily spend budget + concurrency slot (max 3) → body size cap (200 KB) → input validation.
3. Route builds a **dynamic JSON response schema** from the user's selected sections
   (`SECTION_TO_FIELD`), plus language/environment prompt hints (`lib/ai-types.ts`).
   Terminal environments (linux/kali) swap `expectedOutput` for a `steps[]` transcript schema.
4. `lib/ai/client.ts` `generateParsed()` runs the retry policy and deadline budgeting,
   then delegates each individual model call to the **AI Gateway**:

   ```
   route.ts                  never touches a provider
     -> lib/ai/client.ts     retry policy + deadline budgeting   (HOW MANY TIMES)
          -> lib/ai/gateway.ts    routing, failover, health, logging (WHICH PROVIDER)
               -> lib/ai/registry.ts     provider lookup + per-task chains
                    -> lib/ai/registry-store.ts   leaf store (breaks the import cycle)
                    -> lib/ai/providers/*.ts      one adapter each
                         groq.ts        (groq-sdk)
                         gemini.ts      (REST :generateContent)
                         openrouter.ts                           nvidia.ts      /  shared openai-compatible.ts transport
   ```

   Failover order: **Groq -> Gemini -> OpenRouter -> NVIDIA**, configured in
   `lib/ai/config.ts` (the single source of truth for priority, models, retry limits,
   timeouts, health thresholds and task routing — nothing else hardcodes these).

   Providers perform exactly one call, never retry internally, and normalize their
   transport's errors into `ProviderFailure`:
   `timeout | rate_limit | auth | unavailable | transient | permanent`.
   Only `permanent` (400/422 — a malformed request) blocks failover, since every
   provider would reject it identically. An unconfigured provider (no API key) is
   invisible to routing entirely.

   Health tracking (`lib/ai/health.ts`) parks a failing provider in a cooldown so the
   chain stops paying its cost; recovery is automatic once the cooldown elapses.

   The gateway emits one structured line per provider attempt — prompts are never
   logged, and anything key-shaped in an upstream error is redacted:
   `[LabDraft AI] req=... task=... provider=... model=... latency=...ms attempt=N
    fallback=N est_tokens=N status=ok|error ...`

5. Response is JSON-extracted, per-field validated, code normalized *and stripped
   of any AI-emitted comments* (`lib/codeFormat.ts`'s `normalizeCodeBlock` →
   `stripComments`), screenshot specs parsed (`lib/screenshots/spec.ts`), then
   returned. The comment strip runs regardless of which provider produced the
   response, since normalization is the single boundary every downstream consumer
   (screen, PDF, DOCX) reads through.
6. Concurrency slot released; `lib/timing.ts` logs stage timings.

## Global Search & Deep Links

```
lib/search-index.ts   derives ~180 entries from PRACTICAL_LANGUAGES,
     |                TECHNOLOGIES and GENERAL_CATEGORIES; builds each
     |                entry's href from PRACTICAL_PARAMS / CODE_STUDIO_PARAMS
     +-> GlobalSearchDialog   fuzzy match, keyboard nav, recents
              |
              +-> router.push(href)
                       |
                       +-> lib/deep-link.ts   parses the params back, dropping
                            |                 anything that isn't in those same
                            |                 source lists
                            +-> app/practical/page.tsx  (labType, mode, language
                            |                            or category+subject)
                            +-> app/code-studio/page.tsx (language, mode)
```

Pre-selection is applied as **initial state only** — the form hooks take an
optional `initial` argument, so nothing re-applies on re-render and the user can
change any of it after landing. Adding a subject to `GENERAL_CATEGORIES` makes
it searchable and deep-linkable with no other edit.

## Observability

`lib/ai/metrics.ts` is a **pure observer** of the gateway: the gateway records
one attempt into it beside each structured log line and never reads back, so
routing, failover, health and retry behaviour are identical with the module
removed. State is in-memory per serverless instance (like `lib/ai/health.ts`)
and rolls over on a UTC day change.

`/dev` renders it, gated by `lib/dev-auth.ts`: `DEV_DASHBOARD_TOKEN` (16+ chars)
must be set or both the page's API and the route answer 404; a wrong token gets
the same 404, compared in constant time. The token travels in a header and lives
in `sessionStorage`. Prompts and keys cannot appear in the response — the
metrics record type has no field for them, and provider error text passes through
`sanitizeMessage`. Client-side export durations (PDF/DOCX build) are recorded
separately in `lib/client-metrics.ts` (localStorage), because those builds happen
in the browser and the server cannot observe them.

## PDF / DOCX Generation Flow

- Entirely **client-side**. Result state → `lib/labManualPdf.ts` (jsPDF) or
  `lib/labManualDocx.ts` (docx) → browser download.
- Optional front matter: certificate page and 5-column index (`lib/branding.ts` toggles).
- Per-page branding: institution name, logo (downscaled to a data URL, stored in
  localStorage), roll/enrolment number in the footer.
- Terminal-step figures: either a user-uploaded screenshot (`lib/screenshots.ts`,
  session-only) or an **auto-rendered tool skin** drawn to canvas by
  `lib/screenshots/render.ts` + `lib/screenshots/skins/*` from the model's structured
  `screenshot` object.
- Bulk mode can emit one combined lab manual across all practicals.

## Authentication Flow

None for users. There are no accounts, no login, and no server-side user data.
The only credential anywhere in the app is `DEV_DASHBOARD_TOKEN`, a shared secret
for `/dev` (see Observability above) — it authenticates an operator, not a user,
and the app is fully functional without it. Usage counters
(`lib/labdraft-stats.ts`) and branding live in localStorage; abuse control is IP-based
rate limiting only.

## API Structure

| Route | Purpose |
|---|---|
| `POST /api/generate` | Programming practical (single or one bulk item) |
| `POST /api/generate-general` | General (non-programming) practical |
| `POST /api/code-studio` | Code Studio: generate code, or simulate/execute output |
| `POST /api/parse-file` | Extract text from an uploaded syllabus file, then AI-parse into practicals |
| `POST /api/parse-practicals` | AI-parse pasted text into a list of practicals |
| `GET /api/dev/metrics` | Developer dashboard telemetry. 404 unless `DEV_DASHBOARD_TOKEN` is set **and** matched |

All return `apiJson` envelopes; errors go through `jsonError` / `safeErrorResponse`
so provider details never leak to the client.

## Data Flow

```
User input → client validation → /api/* → security preflight → prompt build
   → AI Gateway (failover chain) → parse/validate/normalize → JSON result
   → React result state → (screenshots, branding) → jsPDF / docx → download
```

Nothing is persisted server-side. Browser state: theme, branding, section preferences
(`lib/sectionPrefs.ts`), practical/session counters.
