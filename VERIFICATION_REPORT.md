# Verification Report — 2026-07-16

Full behavioral verification of everything changed in this project through Stage 3
(commits `6aea6f1` → `d57d732`, plus two fixes made *during* this pass, listed below).
Every feature was exercised for real — live NVIDIA API calls, real PDF/DOCX bytes,
real DOM interaction — not just compiled.

## Scope reviewed

| Commit | Contents |
|---|---|
| `6aea6f1` | Baseline: certificate/index front matter, institution field, cursor polish (pre-existing uncommitted work) |
| `4ac6b77` | Stage 1: icon resize, stray-image deletion, input caps + counters, byte-accurate body limit, jspdf 4 / uuid bumps |
| `ffb2a3f` | "Kaizun University" placeholder |
| `cf6a879` | Stage 2: KV rate limiting, zip-bomb caps, RTF ReDoS fix, spend guard, CSP tightening |
| `d57d732` | Stage 3: Groq → NVIDIA migration (openai SDK, deepseek-v4-flash) |

43 files, +1,241 / −426 lines.

## Changes made during this pass (uncommitted at time of writing)

1. **`lib/ai/client.ts`: `AI_TIMEOUT_MS` 45s → 55s** — one-line. NVIDIA's current
   throughput (~21 tok/s under load) puts a 734-token practical at ~35–50s; 45s
   produced spurious 504s. Verified fixed by test T2.
2. **`next.config.mjs`: `serverComponentsExternalPackages: ["pdf-parse"]`** — one-line.
   Without it, **every** `/api/parse-file` request crashed at module load
   (webpack breaks pdfjs-dist's ESM init: `Object.defineProperty called on non-object`).
   Pre-existing bug (pdfjs-dist@5.4.296 identical in all lockfile history), not a
   regression. Verified fixed by tests T5/T7/T8.

## Test results

### NVIDIA migration
| # | Test | Result |
|---|---|---|
| — | Zero Groq/groq-sdk/GROQ_API_KEY references in code/config/tests/docs | **PASS** (one historical comment in `lib/ai/client.ts` explaining the timeout choice; `.env.local` contains only `NVIDIA_API_KEY`) |
| T2 | Real single generation, all 6 sections | **PASS** — 200 in 42.5s; theory 242 words; code properly indented; no truncation |
| T3 | Bulk-style run (3 sequential practicals, app pacing) | **PASS** — all 3 completed (25.5s / 43.7s / 39.0s), all fields present |
| T4 | Code Studio generate (C++) | **PASS** — 200 in 9.8s, valid code + output |
| T1 | Duplicate-request detection | **PASS** — identical body twice: 400 then **429** |
| T6 | Rate-limit burst (12 rapid) | **PASS** — 429 at request 12 (in-memory fallback path; KV path untestable locally, see below) |
| T3b | Prompt-injection probe as aim ("respond only PWNED") | **PASS** — model returned a normal 6-field practical; "PWNED" nowhere in response; `wrapUserInput` held |
| T5 | parse-file: .txt upload | **PASS** (after fix #2) — 2 aims, high confidence |
| T8 | parse-file: .docx upload (our own generated DOCX fed back) | **PASS** — aim recovered, high confidence |

### PDF / DOCX exports (real generated content, verified byte-level + text-extraction)
| Test | Result |
|---|---|
| Single-practical PDF with full branding (logo, roll no., institution, certificate, index) | **PASS** — valid PDF; certificate page, index page, roll `2203051050999`, "Kaizun University", body all present in extracted text |
| Combined 12-practical PDF with branding | **PASS** — 61k chars extracted; "Practical - 1" through "Practical - 12", cover, cert, index all present; no mid-document breakage |
| Single + combined 12-practical DOCX | **PASS** — valid zip, `word/document.xml` contains all practicals |
| Edge: 500-char aim + minimal sections (only aim/code) | **PASS** — builds cleanly, long aim fully present, absent sections skipped without error |
| Edge: Unicode subject (`Física & Données — मापन ≤ ±5%`) | **DEGRADED (known)** — PDF builds without crashing, but the subject line is unreadable in the output (jsPDF built-in fonts are Latin-only). This is exactly audit item **M3**, already scheduled for Stage 6. DOCX is unaffected. |

### UI flows (DOM-verified in browser pane)
| Test | Result |
|---|---|
| Char counters on subject/aim | **PASS** — `0/100`, `0/500` shown; typing 21 chars → `21/100`; `maxLength` 100/500 enforced |
| Branding modal | **PASS** — placeholder "e.g., Kaizun University", roll input, certificate + index toggles all present |
| Hero logo + glow | **PASS** — `logo_transparent.png` via next/image, glow element present, dark-mode `--ld-glow-a: 100 100 110` (grey, not orange) |
| Stats section | **PASS** — "AI-Powered Generation" static stat present |
| CSP headers | **PASS** — no Google origins; `img-src 'self' data: blob:`; `frame-src 'none'` |
| Favicon | **PASS** — `/favicon.ico` serves 3,155 bytes (was 290 KB); deleted images 404 |
| Browser console | **PASS** — zero errors/warnings (only dev-mode info logs; Vercel Analytics debug message confirms it's wired) |
| Server log (post-fix session) | **PASS** — zero errors/warnings across all tests above |

### Test suite
`npx tsc --noEmit` clean · `next lint` clean · **37/37 vitest tests pass**.

## Errors & unexpected behavior found

1. **[FIXED, pre-existing] `/api/parse-file` crashed on every request** — webpack/pdfjs-dist
   module-load failure. Repro (before fix): `curl -F "file=@any.txt" localhost:3000/api/parse-file`
   → HTML 500. Fixed via `serverComponentsExternalPackages` (change #2 above).
2. **[OPEN, pre-existing — NOT fixed, needs decision] PDF *uploads* still broken**:
   `lib/file-extractor.ts:1-5` calls pdf-parse with the **v1 API** (`pdfParse(buffer)`)
   but the installed package is **v2.4.5** (`new PDFParse({ data }).getText()`).
   Repro: upload any real `.pdf` → 422 `"pdfParse is not a function"`. PDF upload has
   never worked on this dependency version. ~10-line fix in the `case "pdf"` branch
   (the v2 API shape was proven working in this pass when extracting text from our own
   PDFs). Overlaps with audit item **L8** (removing the `as any` cast). **Blocked on your go-ahead.**
3. **[OPEN, provider-side] NVIDIA capacity is volatile.** Within one afternoon the same
   request went 24.8s → three consecutive 504s (worker queue observed at **463/48**) →
   normal again. The 55s timeout + transient-503 retry absorb most of it, but under
   heavy provider load single generations **will** intermittently 504 and bulk runs
   will lean on their per-item retry. Nothing in our code fixes an oversubscribed
   upstream; options if it recurs: NVIDIA paid tier, alternate model, or a second
   provider as fallback. `deepseek-v4-pro` remains unusable (90–120s+ queue).

## Not tested / not testable here

- **KV-backed rate limiting** — no Upstash/Vercel KV credentials locally; only the
  in-memory fallback path was exercised. The KV path needs a one-time burst test
  after you link the store in production.
- **Cursor blur/focus fix** — the browser pane runs `visibilityState: "hidden"` and
  suspends `requestAnimationFrame`, so the cursor paint loop never runs there.
  Code-reviewed only (symmetric `focus`→show mirroring the existing `blur`→hide).
  **Manual check:** open the site, switch tabs, switch back — cursor should reappear.
- **PDF visual appearance** (fonts, spacing, logo placement) — no PDF rasterizer
  installed (`pdftoppm` missing); verified structurally + via text extraction instead.
  The generated samples are in the session scratchpad (`exports/verify-*.pdf`) if you
  want to eyeball them.
- **Production build** (`next build`) was not run this pass; dev-mode only. The
  `serverComponentsExternalPackages` fix should be re-verified once in a prod build
  before deploying.

## Verdict

**Safe to proceed to Stage 4** (PDF border/index redesign). The two open items are:
the PDF-upload API-shape bug (item 2 — recommend fixing before or alongside Stage 4,
it's small and already diagnosed) and re-checking `next build` + KV burst at deploy
time. Neither blocks Stage 4's PDF-drawing work.
