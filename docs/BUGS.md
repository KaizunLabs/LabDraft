# LabDraft — Bug Log

Last Updated: 2026-09-21

Append new bugs; never delete resolved entries — update their Status instead.

Template:

```
## BUG-000

Title:
Severity: Critical / High / Medium / Low
Status: Open / Investigating / Fixed / Won't Fix

Description
Cause
Files involved
Possible Fix
Resolution
```

---

## BUG-001

Title: Model emitted literal newlines inside JSON strings, breaking every parse

Severity: Critical

Status: Fixed

**Description**
Instructing the model to "use real \n line breaks" in the `code` field produced
literal newlines inside JSON string values, an invalid JSON document. Measured at a
100% parse-failure rate.

**Cause**
Prompt wording in the response-schema hint.

**Files involved**
- `app/api/generate/route.ts` (`FIELD_SCHEMA_HINT.code`)
- `lib/codeFormat.ts`

**Possible Fix**
Drop the line-break instruction; repair collapsed single-line code deterministically.

**Resolution**
Fixed. Schema hint now says "properly formatted code only; no markdown fences" and
`normalizeCodeBlock` re-expands collapsed code. Parse failure rate 0%.

---

## BUG-002

Title: Immutable cache headers in development broke HMR

Severity: High

Status: Fixed

**Description**
Dev builds served chunks with immutable cache headers, so hot module replacement
loaded stale code after a dev server restart.

**Cause**
Cache headers applied unconditionally regardless of `NODE_ENV`.

**Files involved**
- `middleware.ts`, `next.config.mjs`

**Possible Fix**
Emit `Clear-Site-Data: "cache"` once per dev session, keyed by a per-restart session id.

**Resolution**
Fixed in commit `d8ecd79`.

---

## BUG-003

Title: PDF upload API mismatch + download-button race and stuck loading state

Severity: High

Status: Fixed

**Description**
The PDF upload path called the parse API with a mismatched contract, and the download
buttons could be double-clicked into a race that left the loading state stuck on.

**Cause**
Request/response shape drift between client and `parse-file` route; missing in-flight
guard on the download handlers.

**Files involved**
- `app/api/parse-file/route.ts`, `components/DownloadPdfButton.tsx`,
  `components/DownloadDocxButton.tsx`

**Possible Fix**
Align the payload contract; guard the handlers against re-entry.

**Resolution**
Fixed in commit `26d3c74`.

---

## BUG-004

Title: ReDoS-vulnerable regex and unbounded zip expansion in file parsing

Severity: Critical

Status: Fixed

**Description**
A catastrophic-backtracking regex in input handling, plus uploaded ZIPs that could
expand far beyond their compressed size (zip bomb).

**Cause**
Unbounded regex quantifiers; no decompressed-size ceiling in the extractor.

**Files involved**
- `lib/file-extractor.ts`, `lib/api-security.ts`

**Possible Fix**
Rewrite the regex without nested quantifiers; cap decompressed bytes and entry count.

**Resolution**
Fixed in the Stage 2 hardening pass (`cf6a879`).

---

## BUG-005

Title: Multi-aim practical parsing merged separate aims into one entry

Severity: Medium

Status: Fixed

**Description**
Pasted lists containing multiple aims per line were parsed into a single practical
instead of separate ones.

**Cause**
Parsing logic in the practicals payload/prompt path.

**Files involved**
- `lib/parse-practicals-prompt.ts`, `lib/parse-practicals-payload.ts`

**Possible Fix**
Split on aim boundaries before payload construction.

**Resolution**
Fixed in commit `c331f2b`.

---

## BUG-006

Title: Theme toggle circular-reveal transition failed on WebKit

Severity: Low

Status: Fixed

**Description**
The circular-reveal theme transition did not render in WebKit-based browsers.

**Cause**
Unsupported View Transitions / clip-path animation path in WebKit.

**Files involved**
- `components/ThemeToggle.tsx`, `app/globals.css`

**Possible Fix**
Feature-detect and fall back to an instant theme swap.

**Resolution**
Fixed in commit `fd03df2`.

---

## BUG-007

Title: Homepage deep-links skipped the Single/Multiple step

Severity: Medium

Status: Fixed

**Description**
`/practical?type=...` links from the homepage bypassed step 2 of the form selection.

**Cause**
The deep-link param set both lab type and entry choice.

**Files involved**
- `app/practical/page.tsx`

**Possible Fix**
Have the param pre-select step 1 only.

**Resolution**
Fixed in commit `fd03df2`.

---

## BUG-008

Title: `NEXT_PUBLIC_SITE_URL` still set to the retired labdraft.app domain

Severity: Medium

Status: Open

**Description**
If the deployment's env vars still carry the retired `labdraft.app` origin, it overrides
the `labdraft.in` default and republishes old URLs in sitemap, robots, og:url and the
web manifest.

**Cause**
Env var takes precedence over the in-code default.

**Files involved**
- `lib/site-config.ts`, `.env.example`

**Possible Fix**
Unset `NEXT_PUBLIC_SITE_URL` in the hosting provider's environment.

**Resolution**
Not verified against the live deployment. **Needs Verification.**

---

## BUG-009

Title: Code Studio could send two Groq requests for a single fast click

Severity: Medium

Status: Fixed

**Description**
`runSimulation`/`generateCode` in Code Studio gated re-entrancy on `isLoading`
React state, not a synchronous ref. A fast double-click/tap could invoke the
handler twice before the state update took effect.

**Cause**
Async state used where a synchronous re-entrancy guard was needed.

**Files involved**
- `app/code-studio/page.tsx`

**Possible Fix**
Add a synchronous `inFlightRef`, matching the existing pattern used elsewhere.

**Resolution**
Fixed: added `inFlightRef`, checked at the top of both handlers before any
`setState` call.

---

## BUG-010

Title: AI retry logic wasted calls on permanent errors and under-backed-off on 429s

Severity: Medium

Status: Fixed

**Description**
`generateCompletion` (`lib/ai/client.ts`) retried every non-timeout error once
after a flat 400ms pause, with no regard for the failure type.

**Cause**
One-size-fits-all retry branch; no distinction between transient, permanent,
and rate-limit failures.

**Files involved**
- `lib/ai/client.ts`

**Possible Fix**
Branch on error type: fail fast on `NON_RETRYABLE_STATUSES`, give `Groq.RateLimitError`
a longer wait that honors `retry-after`.

**Resolution**
Fixed. Verified with 7 tests against a mocked Groq client.

---

## BUG-011

Title: Single-practical and single-general generation had no 429 retry

Severity: Low

Status: Fixed

**Description**
Bulk generation already retries a mid-run 429 with a `[10s, 20s]` backoff. The
single-practical and single-general-practical forms had no equivalent.

**Cause**
The retry/backoff logic existed only inside the two bulk hooks, never
extracted for reuse.

**Files involved**
- `lib/api-client.ts` (new `postWithRateLimitRetry`)
- `hooks/useSinglePracticalForm.ts`, `hooks/useGeneralPracticalForm.ts`

**Possible Fix**
Add a shared retry helper using the same backoff schedule and call it from
both single-generation hooks.

**Resolution**
Fixed. Verified with 6 tests.

---

## BUG-012

Title: PowerShell/cmd/zsh practicals silently generated as IDE Code+Output instead of a terminal transcript

Severity: High

Status: Fixed

**Description**
A practical whose language or subject named PowerShell (or cmd, Command
Prompt, zsh, fish) with Environment left on "Auto-detect" resolved to the
`ide` environment instead of `terminal`.

**Cause**
A word-boundary hole in the auto-detect regex in `resolveEffectiveEnvironment`:
`/\b(linux|bash|shell|unix|ubuntu|debian)\b/` — `\bshell\b` could not match inside `"powershell"`.

**Files involved**
- `lib/ai-types.ts` (`resolveEffectiveEnvironment`)
- `components/EnvironmentField.tsx`
- `tests/environment.test.ts`

**Possible Fix**
Match `shell` and `command prompt` unanchored, and add shell names to the word-boundary alternation.

**Resolution**
Fixed in commit `f3b9206`. `shell` and `command prompt` match unanchored; `zsh|fish|cmd|terminal` joined the anchored list.

---

## BUG-013

Title: Floating feedback control covered mobile cards and form fields

Severity: Medium

Status: Fixed

**Description**
The fixed feedback control occupied the same screen area as homepage product cards and the feedback message field on narrow viewports.

**Cause**
The desktop floating-action treatment remained enabled on mobile and was also rendered on its own destination page.

**Resolution**
Fixed in v2.0.2. The floating control is removed from phone/tablet layouts and from `/feedback` itself; desktop behavior is preserved.

---

## BUG-014

Title: Shared header controls collided at the tablet breakpoint

Severity: Medium

Status: Fixed

**Description**
Search labels, session actions, theme controls, and the primary action became visible before the header had enough horizontal room.

**Resolution**
Fixed in v2.0.2. Search expands at the tablet breakpoint and the full desktop action cluster appears only at desktop width.

---

## BUG-015

Title: Feedback categories formed uneven wrapped rows on phones

Severity: Low

Status: Fixed

**Description**
Content-sized pill buttons wrapped into irregular rows that appeared stacked and reduced usable form space.

**Resolution**
Fixed in v2.0.2 with a responsive one-, two-, and four-column category grid, 44px touch targets, and accessible pressed states.
