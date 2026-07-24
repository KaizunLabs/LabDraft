# LabDraft — Changelog

Reconstructed from git history on 2026-07-22. Versions below are retrospective
groupings; the project has shipped continuously from `main`.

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

## Current (Unreleased)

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

## Post-v1.0.5 (Unreleased)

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

## Notes

- The Stage 3 commit migrated AI transport to NVIDIA/DeepSeek, but the current
  implementation (`lib/ai/client.ts`) uses Groq with `llama-3.3-70b-versatile`.
  The migration was evidently reverted in a later commit. **Needs Verification.**
