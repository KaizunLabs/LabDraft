# LabDraft — Bug Log

Last Updated: 2026-09-30

Append new bugs; never delete resolved entries — update their Status instead.

Current local investigation: the [v2.0.7 candidate record](releases/v2.0.7.md) documents silent-terminal validation, environment rendering, subject ranking, and account-history causes and regression coverage. Production remains v2.0.6; account usage configuration and release verification are still pending.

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

---

## BUG-016

Title: Searchable selectors reopened after pointer selection

Severity: Medium

Status: Fixed

**Description**
Subject, language, and environment values committed correctly after a mouse or
touch selection, but the input's focus handler immediately reopened the popup.

**Cause**
Selection returned focus to the combobox after closing it. The synchronous
`focus` event then ran the normal "open on focus" path with no way to identify
that focus as part of the same commit.

**Files involved**
- `hooks/useComboboxCommitFocus.ts`
- `components/subjects/SubjectPicker.tsx`
- `components/LanguagePicker.tsx`
- `components/EnvironmentField.tsx`

**Resolution**
Fixed with a shared one-shot focus gate. Pointer selection closes immediately,
clears the active query state, and preserves focus without reopening; ordinary
later focus and keyboard navigation still open the popup normally. The subject
and language scroll containers now own their actual `listbox` ids and roles.

---

## BUG-017

Title: Completed bulk output was restored into an unrelated fresh workflow

Severity: High

Status: Fixed

**Description**
A new Engineering or General bulk workflow could display the previous session's
"manual ready" state and download actions before anything had been generated in
the current context.

**Cause**
Completed output was persisted as if it were form draft input, without a strict
identity for all generation-defining fields.

**Files involved**
- `lib/generation-result-context.ts`
- `hooks/useBulkPracticalGeneration.ts`
- `hooks/useBulkGeneralPracticalGeneration.ts`
- `app/practical/page.tsx`

**Resolution**
Generated output is session-only. Legacy output keys are removed once, input
draft behavior remains independent, and in-session results are visible only
while their stable context fingerprint matches the current subject, practicals,
mode, language/category, environment, terminal style, sections, instructions,
and reference profile. Start Over and lab/method changes clear output.

---

## BUG-018

Title: Explicit shell environments collapsed to generic Linux output

Severity: Medium

Status: Fixed

**Description**
PowerShell, CMD, Bash, and Terminal selections lost their identity after
resolution, so prompts and commands could use the wrong shell syntax.

**Cause**
`resolveEffectiveEnvironment` mapped several distinct explicit values to the
single `linux` rendering environment.

**Files involved**
- `lib/ai-types.ts`
- `lib/terminalPrompt.ts`
- `lib/execution-contract.ts`
- `lib/screenshots/spec.ts`

**Resolution**
Explicit selections now survive end to end. Auto-detect returns the specific
shell where evidence is available, and preview/PDF/DOCX prompts use matching
PowerShell, CMD, Bash, Kali, Linux, or generic terminal syntax.

---

## BUG-019

Title: Terminal desktop selection and execution command could contradict each other

Severity: High

Status: Fixed

**Description**
A Windows selection could be lost before export, producing macOS traffic-light
chrome around a PowerShell prompt. Changing the terminal style after generation
could also reuse a command built for the previous shell.

**Cause**
`terminalOs` was not propagated through every bulk figure/export path, and
stored execution metadata was treated as immutable presentation data.

**Files involved**
- `components/EnvironmentField.tsx`, `components/ResultSections.tsx`
- `hooks/useAutoFigures.ts`, `hooks/useBulkPracticalGeneration.ts`
- `lib/screenshots/spec.ts`
- `lib/labManualPdf.ts`, `lib/labManualDocx.ts`

**Resolution**
The explicit desktop choice now wins for terminal and VS Code figures, bulk
exports wait for figure rendering to settle, and both exporters draw matching
Windows or macOS chrome. Commands are re-derived from accepted code plus the
current environment while preserving represented stdin.

---

## BUG-020

Title: Exported manuals contained empty screenshot placeholders and duplicate output figures

Severity: Medium

Status: Fixed

**Description**
Missing or failed screenshots produced large `[Insert screenshot: ...]` boxes,
sometimes beside an output transcript that already represented the same result.

**Cause**
PDF/DOCX treated an absent image as an exportable figure, and model-proposed
console figures were not reconciled against the native Output section.

**Files involved**
- `lib/execution-contract.ts`
- `lib/labManualPdf.ts`, `lib/labManualDocx.ts`
- `hooks/useAutoFigures.ts`

**Resolution**
Exports embed and caption only valid image assets; missing/corrupt assets consume
no space. Duplicate console captures are dropped, VS Code figures are reconciled
with accepted code/output, and download actions wait until automatic figure
rendering has settled. A failed figure is reported in the UI and omitted.

---

## BUG-021

Title: PDF prose could contain corrupt glyphs, duplicate algorithm numbers, and repeated aims

Severity: High

Status: Fixed

**Description**
Unsupported arrows/dashes could corrupt in jsPDF's Base-14 fonts, already
numbered algorithms could become `1. 1. ...`, and a long problem statement was
repeated verbatim as the Aim section.

**Cause**
PDF prose had no encoding boundary; numbering ownership was split between the
model and exporter; `aim` served as both source problem and generated objective.

**Files involved**
- `lib/export-text.ts`
- `lib/ai-types.ts`, `app/api/generate/route.ts`
- `lib/labManualPdf.ts`, `lib/labManualDocx.ts`

**Resolution**
The API now preserves the source `problemStatement` separately and requests a
concise generated aim. PDF prose normalizes unsafe punctuation to stable ASCII.
The renderer owns top-level algorithm numbering while preserving nested lettered
steps, and legacy results avoid an identical heading/Aim duplicate.

---

## BUG-022

Title: Java source, filename, compile command, stdin, and displayed output could disagree

Severity: High

Status: Fixed

**Description**
Generated Java could declare `public class Main` while the transcript compiled
and ran a practical-number class. Programs reading stdin could display output
without showing any supplied input.

**Cause**
Code, screenshot, preview, PDF, and DOCX each inferred execution details
independently.

**Files involved**
- `lib/execution-contract.ts`, `lib/terminalPrompt.ts`
- `app/api/generate/route.ts`
- `components/ResultSections.tsx`
- `lib/labManualPdf.ts`, `lib/labManualDocx.ts`

**Resolution**
One execution descriptor now derives Java's public class, `.java` filename,
compile/run command, shell chaining, and represented input lines. The API rejects
new code that reads stdin when no Program Inputs were supplied, while its prompt
requests a deterministic embedded sample in that case. Preview, PDF, DOCX, and
reconciled VS Code figures consume the same contract.

---

## BUG-023

Title: Generator selectors and configuration controls overflowed phone-width viewports

Severity: Medium

Status: Fixed

**Description**
At 320 px, 375 px, and 390 px, the Engineering bulk form widened beyond the
viewport. Searchable selectors, row editors, and configuration tabs were
partially off-screen even though tablet and desktop layouts remained correct.

**Cause**
The form used an implicit CSS Grid track whose automatic minimum inherited the
intrinsic width of text inputs. The lab-type row and three-label configuration
switcher also had no narrow-screen wrapping strategy.

**Files involved**
- `components/PracticalBulkForm.tsx`, `components/GeneralBulkForm.tsx`
- `components/PracticalSingleForm.tsx`, `components/GeneralPracticalForm.tsx`
- `components/generator/GeneratorChrome.tsx`
- `components/ui/ConfigurationPanel.tsx`, `app/globals.css`

**Resolution**
Generator form grids now use an explicit `minmax(0, 1fr)` track, language-mode
headers and lab-type tabs wrap, and configuration tabs stack below 640 px. Live
browser measurements at 320, 375, 390, 768, 1024, and 1440 px found no element
crossing the viewport after the fix.

---

## BUG-024

Title: DAA practical PDF disagreed with code and omitted analysis and edge cases

Severity: High

Status: Fixed, verified, and deployed in v2.0.3

**Description**
The power-set screenshot order did not follow the displayed exclude-first code.
The report called duplicate-producing permutations unique, used a generic
flowchart without the algorithms' choices/backtracking paths, omitted complexity
and edge-case counts, and had truncated/merged headings and incomplete
certificate identity fields.

**Cause**
The generator accepted model-authored output without execution evidence,
multi-algorithm diagrams were not scope-checked, the result contract lacked
analysis/test fields, and exporters had no separate concise index title or
certificate identity inputs.

**Files involved**
- `app/api/generate/route.ts`, `lib/piston.ts`, `lib/execution-contract.ts`
- `lib/ai-types.ts`, `lib/export-text.ts`, `lib/branding.ts`
- `components/ResultSections.tsx`, `components/BrandingModal.tsx`
- `lib/labManualPdf.ts`, `lib/labManualDocx.ts`
- `scripts/fixtures/AlgorithmLab.java`, `scripts/generate-daa-regression.ts`

**Resolution**
The revised PDF uses compiled Java with captured stdout and explicit
normal/duplicate/empty/N-Queens counts. Generation marks output verified only
after successful sandbox execution, otherwise labels it unverified. The review
PDF has three algorithm-specific flowcharts, separate complexity/output-space
analysis and test tables, and corrected headings/captions/pagination. Optional
certificate identity fields remain blank until supplied. The retained 10-page
PDF was rendered and visually inspected page by page. Live AI execution and
final certificate details remain separate follow-ups; see
`docs/releases/v2.0.3.md`.

---

## BUG-025

Title: Partial bulk failures could remove requested practicals from the manual

Severity: Critical

Status: Fixed, verified, and deployed in v2.0.3

**Description**
When some practicals failed, the generated-result array could not represent
the missing identities in an export. An earlier local safeguard locked export
until every item succeeded, but that still prevented users from preserving the
required structure and completing failed slots themselves.

**Cause**
Generated results, failures, completion counts, and document pagination were
separate concerns. There was no permanent ordered manifest that both recovery
UI and exporters treated as the source of truth.

**Resolution**
`lib/practicals/bulk-manifest.ts` now owns every original number/title and slot
status. Engineering and General forms expose safe per-slot retry plus structured
manual completion. Partial PDF/DOCX exports remain available and keep every
requested slot; failed items render formal reserved pages without raw provider
errors. `lib/practicals/bulk-pagination.ts` provides one bounded reservation
policy and canonical PDF page plan, so the index and rendered pages agree and
later numbers are recalculated after retry/manual replacement. Deterministic
coverage includes a 10-item fixture with failures at 2 and 5 and a 3-page
reservation replaced by a 4-page manual.

---

## BUG-026

Title: Generated terminal evidence could overclaim security-tool success

Severity: High

Status: Fixed, verified, and deployed in v2.0.3

**Description**
A structurally valid model response could treat separate `msfconsole` commands
as one persistent session, use HTTP 200 as proof of command execution, pair a
screenshot with the wrong tool, or state that exploitation/shell access
definitely succeeded without observed runtime evidence.

**Cause**
Schema validation checked shape but not a small set of deterministic semantic
contradictions, while terminal examples did not carry a uniform evidence label.

**Resolution**
The Engineering API now runs narrow deterministic consistency checks and allows
one bounded complete-response repair; an unresolved candidate returns an
explicit 502. Tool-dependent transcripts are marked simulated/unverified in
preview, PDF, and DOCX. The validator deliberately does not claim to prove
arbitrary procedures correct; authorized-lab review is still required.

---

## BUG-027

Title: Supabase Git preview failed because production migration history was empty

Severity: High

Status: Fixed and verified in v2.0.3

**Description**
The Git-connected Supabase branch failed its migration phase with
`type "user_role" already exists` (`SQLSTATE 42710`). The repository baseline
was being treated as unapplied even though production already contained the
enum, tables, policies, functions, indexes, storage configuration, and subject
catalog.

**Cause**
The live production schema predated its tracked migration metadata.
`supabase_migrations.schema_migrations` existed but contained no rows, while
all 14 repository migrations had already been reflected in the schema.

**Files involved**
- `supabase/migrations/`
- `supabase/tests/verify.mjs`
- `docs/DATABASE.md`

**Resolution**
The repository creates `public.user_role` exactly once, and a clean replay
passed all 143 database checks. A live object-level audit confirmed five enums,
eight forced-RLS application tables, the expected columns, indexes, policies,
triggers, functions, private buckets, security-invoker view, and 18/268 catalog
seeds. Only the 14 missing migration timestamps were then inserted into the
history table, followed by a branch rebase. No migration SQL was rerun and no
application row, schema object, grant, RLS policy, or Auth setting changed.


---

## BUG-028

Title: Pending bulk practicals were displayed as failed before generation settled

Severity: High

Status: Fixed in v2.0.4

**Description**
A healthy bulk run could show `Failed 0 · Pending 10` while simultaneously
rendering every pending practical as a red `Generation failed` recovery card.
The same panel also said `Partial manual ready to export` even though generation
was still in progress.

**Cause**
The v2.0.3 permanent batch manifest correctly distinguished `pending` from
`failed`, but the Engineering and General result-panel presentation conditions
rendered both states through the same failure-recovery component.

**Files involved**
- `components/PracticalBulkForm.tsx`
- `components/GeneralBulkForm.tsx`
- `lib/practicals/bulk-completion.ts`
- `tests/bulkCompletion.test.ts`

**Resolution**
Pending identities remain in the immutable manifest for ordering and pagination,
but only true failed slots render recovery cards. Active runs now show
`Generating your lab manual`, the success icon appears only for a complete
manifest, and PDF/DOCX actions remain disabled until generation settles.
