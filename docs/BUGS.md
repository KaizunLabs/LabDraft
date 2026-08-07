# LabDraft — Bug Log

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
`/practical?type=...` links from the homepage bypassed step 2 of the stepper, dropping
users straight into a mode they had not chosen.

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


## BUG-009

Title: Code Studio could send two Groq requests for a single fast click

Severity: Medium

Status: Fixed

**Description**
`runSimulation`/`generateCode` in Code Studio gated re-entrancy on `isLoading`
React state, not a synchronous ref. A fast double-click/tap could invoke the
handler twice before the state update (and the button's `disabled` prop) took
effect, sending two POSTs to `/api/code-studio` — and, when in "generate" mode,
two Groq requests — for one user action.

**Cause**
Async state used where a synchronous re-entrancy guard was needed. Every other
generation entry point in the app (`useSinglePracticalForm`,
`useBulkPracticalGeneration`, `DownloadPdfButton`) already used a `useRef`
guard for exactly this reason; Code Studio was the one place it was missing.

**Files involved**
- `app/code-studio/page.tsx`

**Possible Fix**
Add a synchronous `inFlightRef`, matching the existing pattern used elsewhere.

**Resolution**
Fixed: added `inFlightRef`, checked at the top of both handlers before any
`setState` call. Verified in-browser — a double-click now produces exactly one
`/api/code-studio` request; two separate deliberate clicks (after the first
finishes) still correctly produce two.

---

## BUG-010

Title: AI retry logic wasted calls on permanent errors and under-backed-off on 429s

Severity: Medium

Status: Fixed

**Description**
`generateCompletion` (`lib/ai/client.ts`) retried every non-timeout error once
after a flat 400ms pause, with no regard for the failure type: a permanent 4xx
(bad request, auth, etc.) got retried even though a second identical request
can never succeed, and a 429 rate-limit got only 400ms — nowhere near enough
for a per-minute limit to clear, and the SDK's `retry-after` header was never
read.

**Cause**
One-size-fits-all retry branch; no distinction between transient, permanent,
and rate-limit failures.

**Files involved**
- `lib/ai/client.ts`

**Possible Fix**
Branch on error type: fail fast on `NON_RETRYABLE_STATUSES` (400/401/403/404/422),
give `Groq.RateLimitError` a longer wait that honors `retry-after` (capped),
keep the short pause for genuine transient errors (5xx/connection blips).

**Resolution**
Fixed. Verified with 7 tests against a mocked Groq client covering all three
branches, the `retry-after` header, and the deadline-budget skip path.

---

## BUG-011

Title: Single-practical and single-general generation had no 429 retry

Severity: Low

Status: Fixed

**Description**
Bulk generation already retries a mid-run 429 with a `[10s, 20s]` backoff. The
single-practical and single-general-practical forms had no equivalent — a
transient rate limit surfaced immediately as a generic "Generation failed" to
the student.

**Cause**
The retry/backoff logic existed only inside the two bulk hooks, never
extracted for reuse.

**Files involved**
- `lib/api-client.ts` (new `postWithRateLimitRetry`)
- `hooks/useSinglePracticalForm.ts`, `hooks/useGeneralPracticalForm.ts`

**Possible Fix**
Add a shared retry helper using the same backoff schedule and call it from
both single-generation hooks, without touching the bulk hooks' existing
(already-working) implementation.

**Resolution**
Fixed. Verified with 6 tests (success path, header/body shape, backoff timing
via fake timers, exhaustion, non-429 pass-through, abort mid-backoff).

---

## BUG-012

Title: PowerShell/cmd/zsh practicals silently generated as IDE Code+Output instead of a terminal transcript

Severity: High

Status: Fixed

**Description**
A practical whose language or subject named PowerShell (or cmd, Command
Prompt, zsh, fish) with Environment left on "Auto-detect" resolved to the
`ide` environment. Two consequences, only the second of which was visible:

1. **Generation correctness (the real damage).** The prompt and the renderer
   both branch on the effective environment. An `ide` result is a single
   Code + Expected Output pair; a terminal result is a `steps[]` transcript of
   run-command/observation pairs with screenshot slots. So a PowerShell
   scripting practical was generated and exported in the wrong shape
   entirely — not a formatting nit, a wrong document.
2. **The missing control.** The Mac/Windows "Terminal style" toggle is shown
   only when the EFFECTIVE environment is a terminal, so it never appeared
   for these practicals. This is how the bug was noticed.

`lib/technologies.ts` offers PowerShell as a selectable technology, so this
was reachable through the normal stack picker, not an exotic free-text entry.

**Cause**
A word-boundary hole in the auto-detect regex in `resolveEffectiveEnvironment`:

```
/\b(linux|bash|shell|unix|ubuntu|debian)\b/
```

`\bshell\b` cannot match inside `"powershell"` — there is no word boundary
between `power` and `shell`, because both are word characters. The same `\b`
that correctly anchors `linux` and `bash` (and stops `bashful` matching) is
what excluded every shell whose name embeds "shell" rather than standing alone.
`cmd`, `command prompt`, `zsh` and `fish` were simply never in the list.

The gap was invisible because the explicit "Terminal / Shell (Linux)" and
"Terminal / Shell (Kali Linux)" options bypass the regex entirely — the
control and the rendering both worked perfectly whenever a user selected an
environment by hand, so only the default path was broken.

**Files involved**
- `lib/ai-types.ts` (`resolveEffectiveEnvironment`)
- `components/EnvironmentField.tsx` (consumer — the `showOs` condition)
- `tests/environment.test.ts`

**Possible Fix**
Match `shell` and `command prompt` unanchored, and add the remaining shell
names to the word-boundary alternation.

**Resolution**
Fixed in commit `f3b9206`. `shell` and `command prompt` now match without a
leading boundary; `zsh|fish|cmd|terminal` joined the anchored list.

`console` was deliberately NOT added: "Console Application" is a standard
C#/Java IDE practical, and matching it would have inverted this bug — turning
correct IDE practicals into terminal transcripts. A test pins that exclusion
alongside the PowerShell regression.

Note for W8: the report that prompted this was "the Terminal style toggle is
missing entirely", which did NOT reproduce — the toggle works in both the
single and bulk Engineering Lab forms on a production build whenever the
effective environment is a terminal. The UI was fine; the inference feeding it
was not. Worth remembering that a missing conditional control is more often a
wrong condition than a lost component.
