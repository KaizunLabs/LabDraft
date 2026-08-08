# LabDraft v1.0.6 — Product Experience Update

Released 2026-07-24.

A UX, navigation, discoverability and developer-experience release. Nothing was
redesigned: every new surface is assembled from the existing engineering-paper
tokens and component classes, the AI Gateway's architecture is untouched, and no
prompt changed.

---

## What users get

**The first screen finally sells the product.** All three product cards are now
fully visible — verified at 1280×800, 1366×768 and 1440×900, where previously
each one cut the cards off. The fix was a rebalance, not a shrink: the hero
sizes to the viewport minus the navbar and distributes that space deliberately,
with the type scale re-tuned so the headline still lands first. On a very short
window (1280×700) it degrades gracefully — illustration and card title stay
above the fold.

**Search from anywhere — Ctrl/Cmd + K.** A command palette in the navbar covers
every language, technology, category and subject LabDraft supports. It is
keyboard-first (arrows, Home/End, Enter, Escape), fuzzy, and remembers recent
selections.

The part that matters: **a result pre-selects everything.**

| You search | You get |
|---|---|
| `Python` | Programming Lab · Single Practical, with Python selected |
| `Python` | Programming Lab · Multiple Practicals, with Python selected |
| `Python` | Code Studio, with Python selected |
| `Biology` | General Practical · Single, Life Sciences + Biology selected |
| `Biology multiple` | General Practical · bulk form, ready to type aims |
| `SQL` | Programming Lab and Code Studio |
| `Physics` | General Practical |

No screen asks you to re-choose what you just typed.

**35 new lab subjects.** Three new categories — Life Sciences, Earth & Applied
Sciences, Health & Pharmaceutical Sciences — plus Applied Physics, Applied
Chemistry and Material Science in the existing one. Biology, Botany, Zoology,
Microbiology, Biotechnology, Biochemistry, Genetics, Human Anatomy, Plant
Physiology, Ecology, Geology, Food Science, Agricultural Science, Pharmacology
and more, each with section guidance shaped for how that subject's write-ups
actually read (wet-lab subjects get "Materials Required" and "Media/Reagents",
not "Apparatus" and "Calculations").

**Generation tells you what it is doing.** One progress component, reused by
Programming Lab, General Practical, Code Studio and the PDF exports, with a bar
per stage — Generating Theory, Generating Algorithm, Generating Code, Building
Practical, Rendering PDF, Preparing Download. Each generator narrates only the
stages it genuinely has.

**A public changelog at `/changelog`.** A release timeline and a three-column
roadmap (Completed / In Progress / Planned) with status badges, in the editorial
register of Linear/Vercel/Raycast release notes. It renders entirely from one
structured file (`lib/release-notes.ts`) — future releases are added by editing
that data, never the page.

**A refined brand.** The primary accent moved from a bright orange-copper to a
deeper, less-saturated **burnished copper** — the same identity, made to feel
like warm engineering metal rather than bright orange. One token drives buttons,
active states, borders, focus rings, hero accents and the logo glow, so the
whole product shifted together; the General Practical and Code Studio accents are
deliberately untouched.

---

## What operators get

A developer dashboard at **`/dev`**, off by default.

- **Provider health** for Groq, Gemini, OpenRouter and NVIDIA: status, current
  model, average and last latency, success and failure rate, request count,
  cooldown remaining, last error, last request time.
- **Today's metrics:** requests, tokens, fallbacks, retries, average generation
  time, average PDF build time.
- **Provider usage distribution** and a **live feed** of the last 40 attempts.

Enable it by setting `DEV_DASHBOARD_TOKEN` (16+ characters):

```bash
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```

With the variable unset — the default, and what production looks like unless
someone opts in — both `/dev`'s API and the page behave as if the feature does
not exist (404). A wrong token gets the same 404, compared in constant time.
There is no `NODE_ENV === "development"` bypass, because preview deployments run
as production and would otherwise expose it.

**Two things it can never show:** prompts and API keys. The metrics store has
nowhere to put a prompt, and provider error text is redacted through the same
`sanitizeMessage` the server logs use. Counters are in-memory and per
serverless instance — the dashboard says so rather than implying a fleet total.

---

## Honesty notes

- **Progress bars do not invent progress.** There is no progress channel from
  the server (routes return once, at the end), so the sequence advances through
  the cheap early stages, then *waits* at the network-bound stage — capped at
  92%, never 100% — until a response genuinely arrives. Export progress
  advances only at the two boundaries a synchronous jsPDF build can expose.
- **"Average PDF build" is per browser.** PDF/DOCX generation is entirely
  client-side, so the server cannot observe it. Rather than add a public
  telemetry endpoint for a number nobody acts on in real time, durations stay in
  `localStorage` and the tile is labelled accordingly.
- **Metrics are an observer, not a participant.** `lib/ai/metrics.ts` is
  written to by the gateway and never read back by it; routing, failover, health
  and retries behave identically with the module removed.

---

## Performance

- No new dependencies.
- The palette (dialog + index + matcher) is a lazily-imported, `ssr: false`
  chunk — a visitor who never searches downloads none of it.
- Progress bars fill via `transform: scaleX()` on a composited layer, so they
  cost no layout even while a PDF build occupies the main thread.
- Homepage first-load JS: **115 kB** (`/` route 9.63 kB).

## Tests

455 passing (80 new), covering search ranking and href round-trips, deep-link
parsing defences, the expanded catalogue's invariants, stage presets, the
dashboard's token gating, metrics aggregation and error redaction, and the
release-notes data invariants behind `/changelog`.
