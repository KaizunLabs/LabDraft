# LabDraft — Architecture

Last Updated: 2026-07-22

## Tech Stack

- **Framework:** Next.js 14 (App Router), React 18, TypeScript 5
- **Styling:** Tailwind CSS 3 + `app/globals.css` design tokens (engineering-paper design system, light/dark themes)
- **AI provider:** Groq SDK (`llama-3.3-70b-versatile` by default, `AI_MODEL` overridable)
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
  practical/    Lab manual generator (programming + general lab)
  code-studio/  Code generation & output simulation
  feedback/ privacy/ terms/   Static pages
  layout.tsx manifest.ts robots.ts sitemap.ts error.tsx not-found.tsx
components/     ~50 client components (forms, steppers, exports, chrome, theming)
hooks/          Form + generation state machines, screenshot map, stage progress
lib/            Domain logic: AI client, prompts, validation, security, exports, screenshots
lib/screenshots/skins/   Canvas renderers for terminal/nmap/jadx/wireshark/burp
tests/          Vitest unit tests
public/         Logos, favicons, PWA icons
middleware.ts   Dev-only cache invalidation
```

## Main Components

| Area | Entry point |
|---|---|
| Home | `app/page.tsx` → `components/HomePageContent.tsx`, `HomeHero`, `StatsSection`, `TechMarquee` |
| Practical generator | `app/practical/page.tsx` → `LabTypeSelector`, `PracticalStepper`, single/bulk forms |
| Programming forms | `PracticalSingleForm`, `PracticalBulkForm` (+ paste / upload / one-by-one editors) |
| General lab forms | `GeneralPracticalForm`, `GeneralBulkForm` |
| Results | `ResultSections`, `GeneralResultSections`, `ScreenshotSlot` |
| Exports | `DownloadPdfButton`, `DownloadDocxButton`, `DownloadGeneral*Button`, `DownloadCombinedLabManualButton` |
| Code Studio | `app/code-studio/page.tsx` → `VsCodeChrome`, `TechSelect`, `TechMultiSelect` |
| Branding | `BrandingContext`, `BrandingModal`, `BrandingButton`, `lib/branding.ts` |
| Theming | `ThemeToggle` (circular-reveal transition), `PageBackground`, `CustomCursor` |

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
   route.ts
     -> lib/ai/client.ts      retry policy + deadline budgeting (provider-agnostic)
          -> lib/ai/gateway.ts     provider routing + structured logging
               -> lib/ai/types.ts      the AiProvider contract
                    -> lib/ai/providers/groq.ts   the only registered provider
                         -> groq-sdk
   ```

   Providers perform exactly one call and never retry internally; they translate their
   SDK's failures into a normalized `ProviderFailure` (`timeout` | `rate_limit` |
   `permanent` | `transient`), which is what the retry loop branches on. `groq-sdk` is
   imported in exactly one file. One retry on parse failure or transient error, hard 55s
   call ceiling inside the route's `maxDuration = 60`.
   The gateway emits one structured line per call:
   `[LabDraft AI] provider=... model=... latency=...ms attempt=N status=ok|error ...`
5. Response is JSON-extracted, per-field validated, code normalized (`lib/codeFormat.ts`),
   screenshot specs parsed (`lib/screenshots/spec.ts`), then returned.
6. Concurrency slot released; `lib/timing.ts` logs stage timings.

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

None. There are no accounts, no login, and no server-side user data. Usage counters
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

All return `apiJson` envelopes; errors go through `jsonError` / `safeErrorResponse`
so provider details never leak to the client.

## Data Flow

```
User input → client validation → /api/* → security preflight → prompt build
   → Groq → parse/validate/normalize → JSON result
   → React result state → (screenshots, branding) → jsPDF / docx → download
```

Nothing is persisted server-side. Browser state: theme, branding, section preferences
(`lib/sectionPrefs.ts`), practical/session counters.
