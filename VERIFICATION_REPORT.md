# Verification Report — 2026-07-16 (updated same day, follow-up pass)

This is a follow-up to the earlier same-day report. That pass found two open items
(PDF-upload broken, "PDF generation flaky" unexplained) and three untestable items
(KV rate limiter, cursor focus fix, visual PDF rendering) and left production
`next build` unverified. This pass closes out all four requested items. Sections
below are new; the original report's NVIDIA-migration and export test tables still
hold and aren't repeated.

## 1. PDF-upload fix (previously open item #2)

**Root cause confirmed and fixed.** `lib/file-extractor.ts` imported `pdf-parse`
expecting its v1 shape (`pdfParse(buffer) → { text }`), but the installed package is
v2.4.5, which exports a `PDFParse` class instead:

```ts
// before
const pdfParse = ((_pdfParse as any).default || _pdfParse) as (buf: Buffer) => Promise<{text:string}>;
const data = await pdfParse(buffer);

// after
const parser = new PDFParse({ data: new Uint8Array(buffer) });
const result = await parser.getText();
await parser.destroy();
```

Confirmed via Node inspection that v2.4.5's only usable export is `PDFParse` (a class
with `getText()`, `getInfo()`, etc.) — there was never a working code path for PDF
uploads on this dependency version.

**Tests added:** `tests/file-extractor.test.ts` now builds a real two-page PDF with
jsPDF (not a mock) and round-trips it through `extractTextFromFile`, asserting both
pages' text comes back correctly. This is the regression guard requested — if the
pdf-parse API shape breaks again, this test fails immediately instead of silently
shipping a broken upload path.

**Live verification:** built a real PDF via jsPDF and POSTed it to the running
`/api/parse-file` route (not just the unit test) — `HTTP 200`, both practicals
recovered correctly (`"implement quicksort"`, `"implement merge sort"`), confidence
`high`. PDF upload works end-to-end for the first time on this dependency version.

`tsc`/lint/38 tests all pass (37 → 38, the one new test).

## 2. "Single-PDF generation needs 2-3 attempts" — root cause found and fixed

Investigated all four named hypotheses (race condition, async font loading, stale
closure, button re-enabled too early). Findings:

- **Async font loading**: not applicable — the codebase only uses jsPDF's built-in
  fonts (times/courier); no `doc.addFont()` TTF embedding exists yet (that's Stage 6's
  M3, not built). Ruled out.
- **Stale closure on Generate**: `handleGenerate` in `useSinglePracticalForm.ts` is a
  plain function redefined every render, not memoized — always closes over current
  state. Ruled out.
- **Generate button re-enabled early / overlapping AI calls**: `disabled={!canGenerate
  || loading}` already correctly gates this. Ruled out.
- **The actual bug — found by inspecting `DownloadPdfButton.tsx` and
  `DownloadCombinedLabManualButton.tsx`**: neither had *any* loading state, disabled
  state, or error handling. The PDF build (`buildSinglePracticalPdf` /
  `buildCombinedLabManualPdf` + `doc.save()`) runs **fully synchronously on the main
  thread**. For a document with a branding logo and several code-heavy sections, this
  can block long enough that the button never visually reflects a click, so a user
  clicks again — and again — each click firing a fresh, independent, unguarded build.
  This is squarely "the button being clickable again before the previous attempt has
  resolved," just on the **download** step, not the AI-generation step. Sibling
  component `DownloadDocxButton.tsx` already had the correct `busy`/try-finally
  pattern for comparison, confirming this was an inconsistency rather than a
  structural constraint.

**Fix applied** to `DownloadPdfButton.tsx`, `DownloadCombinedLabManualButton.tsx`, and
(for consistency + its own missing error handling) `DownloadDocxButton.tsx`:
- `busy` state → button shows "Generating PDF..." and is visually disabled.
- A `useRef` re-entrancy guard, **not just the `busy` state** — this distinction
  matters and was caught by my own stress-testing (below): a `useState` guard alone
  only takes effect after React's next render commits, so two clicks arriving before
  that commit both read the same stale `busy=false` and both proceed. A ref mutates
  synchronously and closes that window regardless of render timing.
- try/catch around the build+save, surfacing `e.message` in the UI instead of an
  unhandled exception that silently does nothing.
- A one-tick yield (`setTimeout(resolve, 0)`) before the synchronous build, so the
  "Generating..." label actually gets a chance to paint first.

**A self-caught regression, worth flagging:** my first version of that yield used
`requestAnimationFrame` (double-rAF) instead of `setTimeout`. Testing in this
environment's browser pane — which reports `document.visibilityState: "hidden"` /
`hasFocus: false` at all times — proved that choice was wrong: `requestAnimationFrame`
is fully suspended for the lifetime of a hidden document per spec, so if a real user
backgrounds the tab right after clicking Download, the button would get stuck on
"Generating PDF..." **forever**. That's a worse bug than the one being fixed. Switched
to `setTimeout(resolve, 0)`, which is only throttled in background tabs, never
suspended indefinitely. Re-tested after the switch — see below.

### How this was verified (real browser, real clicks, not just code review)

Live NVIDIA calls were highly volatile during this session (documented below), so to
isolate the button fix from AI latency, the app's own `/api/generate` fetch was
intercepted with a scoped mock returning **genuinely NVIDIA-generated content fetched
earlier this same session** (a real stack-implementation practical) — this exercises
the exact same `handleGenerate → setResult → DownloadPdfButton` code path, just
without waiting on a live call each time.

| Test | Result |
|---|---|
| 5 sequential clicks, 300ms apart (realistic re-click pace) | **PASS** — 5/5 fired on first click, `URL.createObjectURL` called once per click, button returned to enabled/normal label after each |
| 5 clicks fired with **zero delay**, tight synchronous loop (the actual overlapping-runs scenario) | **PASS after the ref-guard fix** — exactly **1** download fired (not 5); button correctly returned to normal state. *Before* the ref fix, this same test produced 5 downloads (proving the state-only guard was insufficient) |
| Forced exception (`URL.createObjectURL` made to throw) | **PASS** — error text appeared in the UI, button recovered to enabled state, no hang |
| Same 5-click sequential test, but confirmed the tab was `hidden`/unfocused throughout (the exact condition that breaks rAF) | **PASS** — with `setTimeout` fix in place, all 5 succeeded despite the hidden-tab condition. *Before* switching from rAF, this exact scenario produced 0/5 downloads (stuck on "Generating PDF...") |

This is a genuine, reproducible client-side bug that is now fixed and regression-
tested against both the realistic case and the adversarial case.

## 3. Previously-untestable items — now resolved or clearly bounded

### KV-backed rate limiter — still not testable, and here's the proof why

No `UPSTASH_REDIS_REST_URL`/`KV_REST_API_URL` credentials exist in `.env.local`, and
there's no `.vercel` project link or `vercel` CLI in this environment. I checked
whether the live production site (`labdraft.in`) might already have Stage 2's code —
**it does not**: its `Content-Security-Policy` header still lists the old Google
ads/GTM origins that Stage 2 explicitly removed, proving the deployed site predates
even Stage 1. Local git also confirms this branch is 6 commits ahead of
`origin/main` and unpushed. There is no environment — local or live — where this
session's KV code is both reachable and reachable with real credentials. **This
remains genuinely blocked on you**: either paste real Upstash/KV REST credentials into
`.env.local` for a local test, or push+deploy so I can burst-test against the live
(then-updated) site.

### Cursor blur/focus fix — code-verified; visual confirmation still needs a real browser

Re-attempted with a fresh approach (opening a second tab, switching the fronted tab)
— the pane's document still reports `visibilityState: "hidden"` / `hasFocus: false`
regardless, which appears to be structural to how this automation tool's browser pane
works, not something a different test technique can route around. Dispatching
synthetic `blur`/`focus` events confirms the listeners are attached and don't error,
but the actual visual repaint depends on the `requestAnimationFrame` loop that (as
shown conclusively in section 2 above) never runs on a hidden document — so the
end-to-end visual result genuinely cannot be observed from inside this tool.
**Unchanged from the prior report**: open the site in a real browser, switch tabs away
and back, confirm the cursor reappears. This is a 5-second check only you can do here.

### Visual PDF rendering — attempted three approaches, all blocked by the same root cause

1. `Read` tool on the PDF directly → `pdftoppm is not installed` (poppler absent,
   consistent with prior memory note).
2. Serving the PDF and navigating the browser pane directly to it → triggers a native
   "save file" dialog instead of rendering (this tool doesn't drive that dialog).
3. Rendering via `pdfjs-dist`'s own canvas-based renderer in a same-origin HTML page
   (bundled `pdf.min.mjs`/`pdf.worker.min.mjs` from `node_modules`, no CDN/CSP issue) —
   the document loaded (6 pages detected correctly) but **hung indefinitely at
   `page.render(...).promise`**. Instrumented the render pipeline stage-by-stage and
   confirmed it stalls specifically at the canvas-draw step — consistent with pdf.js
   internally yielding via `requestAnimationFrame` between render batches, which is the
   *exact same suspended-rAF condition* documented in section 2. This isn't a code bug
   in LabDraft; it's the same environmental constraint blocking a second, unrelated
   piece of software (pdf.js) for the identical reason.

Given three independent approaches all dead-ended on the same root cause, further
attempts in this tool aren't worth pursuing. **Verification remains at the level
already done**: byte-level PDF validity (`%PDF-` header, `%%EOF` trailer), correct
page counts, and full text-extraction round-trips confirming every expected piece of
content (certificate, index, roll no., institution name, all practical numbers, cover
page) is present and in order. This is strong correctness evidence short of a pixel
inspection. Recommend you open one exported PDF locally to eyeball borders/spacing/
logo placement — that's the one check in this whole pass that only you can complete.

### Production build — now run, clean, and used for two additional real findings

`npm run build` completed with **zero errors**, all 12 routes compiled (4 dynamic API
routes, 8 static/prerendered pages). One cosmetic-only observation: the "no KV store
configured" warning fires during `next build`'s static-generation phase (harmless,
just noisy — it's the same module-level warning meant for runtime, firing early
because `NODE_ENV=production` is already true at build time).

Running the identical `next start` production server surfaced two things worth
knowing, found by comparing against dev-mode behavior:

1. **Confirmed dev-mode-only latency artifact.** The same `/api/generate` request
   that reliably needed 55-58+ seconds under `next dev` completed in **26.1s** and
   **44.3s** under `next start` (production) — matching a standalone Node script
   calling the same NVIDIA SDK directly (29.3s) and a raw `curl` to the provider
   (28.9s) far more closely than the ~2x-slower dev-mode numbers. This means the
   generation-timeout risk observed repeatedly while testing locally in `next dev`
   is **not representative of what will actually run in production** — Next's dev
   server (webpack, HMR, `instrumentationHook` fetch tracing) adds real, measurable
   overhead that the production build does not have. This is genuinely reassuring:
   the "provider volatility" finding from the earlier report is real, but production
   requests will run closer to the provider's raw latency, not roughly double it.
2. **NVIDIA's raw latency is still real and variable** even in production: 26.1s and
   44.3s for comparable requests, and separately several outright 504 timeouts were
   observed against the live provider during this session (unrelated to our app —
   confirmed via a direct `curl` straight to `integrate.api.nvidia.com` that also
   timed out at one point). This is upstream provider variance, not fixable from our
   side beyond what's already in place (55s timeout, one transient-503 retry). It is
   the accurate explanation for occasional real-world "Generate" failures requiring a
   user retry — separate from, and unrelated to, the download-button bug in section 2,
   which was a genuine client bug now fixed.

## Full current test-suite status

`npx tsc --noEmit` clean · `next lint` clean · `next build` clean (12 routes, 0
errors) · **38/38 vitest tests pass** (37 from the prior pass + 1 new real-PDF-upload
regression test).

## Summary of what changed in this follow-up pass

| File | Change |
|---|---|
| `lib/file-extractor.ts` | Fixed PDF-upload to use pdf-parse v2's `PDFParse` class API |
| `tests/file-extractor.test.ts` | New test: builds and round-trips a real PDF |
| `components/DownloadPdfButton.tsx` | Added busy/error state, ref-based re-entrancy guard, `setTimeout` yield, try/catch |
| `components/DownloadCombinedLabManualButton.tsx` | Same fix, for the bulk PDF export |
| `components/DownloadDocxButton.tsx` | Added the same ref guard + error surfacing for consistency (it already had `busy` state, but no ref guard and no error handling) |

## Verdict

**Still safe to proceed to Stage 4.** Both previously-open items from the original
report are now resolved: PDF upload works and is regression-tested; the "needs
several attempts" symptom had a real, fixable client-side root cause that's now fixed
and stress-tested (including a bug I introduced and caught in my own first attempt at
the fix). Production build is clean and its latency profile is meaningfully better
than what dev-mode testing suggested.

Two items remain genuinely blocked on you, not on further investigation here:
1. **KV rate limiter burst test** — needs either real Upstash/KV credentials in
   `.env.local`, or a push+deploy so I can test against the live site.
2. **Visual PDF inspection** and **cursor tab-switch check** — both require a real,
   focused browser window; this tool's browser pane is structurally unable to provide
   one (proved three different ways for the PDF case alone).

Neither blocks Stage 4's PDF-drawing work, which doesn't depend on either.
