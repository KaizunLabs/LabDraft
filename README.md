# LabDraft

> AI-powered lab manual and practical write-up generator for engineering and science students.
> Live application: [labdraft.in](https://labdraft.in)

**Current release:** v2.0.6 — Bulk Input & Capacity Recovery

The v2.0.6 update aligns multi-paragraph Engineering aim limits across the form and API,
checks a whole batch before generation, and adds bounded automatic recovery for short
free-provider cooldowns. Deterministic scripts reproduce the local DAA, safe MFW, and
reserved-page PDF/DOCX review artifacts under the ignored
`output/` directory; the [step-by-step release record](docs/releases/v2.0.3.md)
is versioned instead of generated binaries.
Certificate identity fields are intentionally blank until supplied.

LabDraft drafts laboratory manuals and practical write-ups for university engineering and science courses. It parses course syllabi and aims, generates structured practical sections (aim, theory, algorithm, comment-free code, observation tables, and conclusion), and renders client-side PDF/DOCX exports with institution headers, optional certificates, and terminal output skins. Review generated content and certificate details before submission. AI generation runs through a free-only production gateway (Groq primary, then Gemini, then OpenRouter's explicit free route) supporting both single-voice sequential and multi-provider parallel bulk generation modes. Authenticated user accounts powered by Supabase provide cloud persistence, revision history, and personal practical libraries.

<p align="center">
  <img src="docs/screenshots/hero-demo.gif" alt="LabDraft product preview" width="100%">
</p>

---

## Features

- **Engineering & Science Generators**: Single and bulk generation for 268+ global subjects across 18 engineering and natural science branches.
- **Multi-Provider AI Gateway**: Free-only production failover across Groq, Gemini, and OpenRouter `cohere/north-mini-code:free`, with health cooldowns and graceful capacity exhaustion. NVIDIA remains diagnostic-only.
- **Accurate vs. Fast Bulk Modes**: Sequential single-voice generation for uniform manuals, or parallel fan-out (up to 3 concurrent items) for rapid drafting.
- **Client-Side Document Export**: In-browser PDF and DOCX generation with `Courier-Bold` monospaced code, custom institution branding, certificates, and table-of-contents front matter.
- **Terminal Output Skins**: macOS and Windows Terminal skins for command-line practical figures, plus AI-rendered SVG diagrams and observation tables.
- **Cloud Library & Versioning**: Supabase Auth and Postgres database for cloud-saved practicals, favourite tagging, and revision history.
- **Code Studio Workstation**: Multi-tech single-file code generation and simulated/Piston sandbox execution.
- **Algorithm-Practical Review Data**: When an Algorithm section is requested, Engineering results include assumptions, complexity (including stored answers), and edge-case test counts. Generated output is marked verified only after successful sandbox execution; otherwise it is explicitly unverified.
- **Failure-Tolerant Bulk Export**: Engineering and General bulk runs preserve every requested number and original title in a permanent ordered manifest. Failed slots can be retried or completed manually, and partial PDF/DOCX exports keep them as clearly labelled reserved pages instead of silently dropping them.
- **Command Palette & Typeahead**: `Ctrl/Cmd + K` global search with form pre-selection and subject typeahead matching abbreviations (`DAA`, `OOP`, `SEPM`).
- **Responsive Product Experience**: Collision-free homepage, navigation, and feedback layouts from compact 320px phones through desktop workstations.
- **Read-Only Database Health Check**: A protected daily Vercel Cron request performs one minimal Supabase read without fake accounts, sessions, or database writes.

---

## Screenshots

| Workstation & Generator | Document Export |
|---|---|
| ![LabDraft Workstation](docs/screenshots/workstation.png) | ![PDF Export Preview](docs/screenshots/pdf-export.png) |

| User Dashboard & Library | Code Studio |
|---|---|
| ![Saved Library](docs/screenshots/library.png) | [![Code Studio](docs/screenshots/code-studio-demo.gif)](docs/screenshots/code-studio.png) |

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Framework** | Next.js 14 (App Router), React 18, TypeScript 5 |
| **Styling & UI** | Token-driven CSS system (`globals.css`), Lucide icons (`lib/icons.ts`) |
| **Backend & Auth** | Supabase Postgres, `@supabase/ssr` middleware, Row Level Security (RLS) |
| **AI Gateway** | Groq SDK, Gemini API, OpenRouter API; NVIDIA adapter for manual diagnostics only |
| **Document Exports** | `jspdf`, `docx`, `html2canvas` |
| **Testing** | Vitest unit/integration tests plus 143 isolated database checks; exact results are recorded per release |

---

## Architecture Overview

```
User Form / API Request
        │
        ▼
   Next.js 14 API Route ──► Security Preflight (Rate limit, Deduplication, Budget)
        │
        ▼
   lib/ai/client.ts ──► Deadline Budget & Retry Controller
        │
        ▼
   lib/ai/gateway.ts ──► Free-Only Routing & Failover Chain
        ├─► Groq (openai/gpt-oss-120b) — Primary
        ├─► Gemini (gemini-3.8-flash) — Secondary
        ├─► OpenRouter (cohere/north-mini-code:free) — Fallback
        └─► Temporary-capacity error when all free tiers are unavailable
        │
        ▼
   Response Normalizer ──► Comment Stripper & Schema Validator
        │
        └─► Optional Piston code execution for supported Engineering output
             (capture stdout or mark model output unverified)
        │
        ▼
   React Client / Supabase DB / Client-side PDF & DOCX Exporter
```

For full architectural details, see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## Getting Started

### Prerequisites

- **Node.js**: v18.0.0 or higher
- **Package Manager**: npm 9+
- **Supabase Account**: Required for auth and database features (or local Supabase CLI)

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/kaizunLabs/LabDraft.git
   cd LabDraft
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

### Environment Variables

Create a `.env.local` file in the root directory. Configure the following environment variable names according to your environment:

| Variable Name | Purpose |
|---|---|
| `GROQ_API_KEY` | Primary AI provider key for `openai/gpt-oss-120b`. |
| `GEMINI_API_KEY` | Fallback AI provider API key for Google Gemini. |
| `OPENROUTER_API_KEY` | Fallback key for the explicit OpenRouter `:free` route. |
| `NVIDIA_API_KEY` | Optional key for manual NVIDIA diagnostics only. |
| `AI_ALLOW_PAID_MODELS` | Paid-model override gate; defaults to `false`. |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL for Auth and REST client. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anonymous API key for client-side requests. |
| `CRON_SECRET` | Server-only secret authorizing Vercel's daily read-only Supabase health check. |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role secret for admin tasks. |
| `DEV_DASHBOARD_TOKEN` | Secret token required to access the `/dev` telemetry dashboard. |
| `PISTON_URL` | Optional endpoint URL for a self-hosted Piston code execution sandbox. |
| `PISTON_API_KEY` | Optional authorization value for a configured Piston endpoint. |
| `UPSTASH_REDIS_REST_URL` | Optional Upstash Redis REST URL for distributed rate limiting. |
| `UPSTASH_REDIS_REST_TOKEN` | Optional Upstash Redis REST Token. |

### Development, Testing & Build Commands

```bash
# Start local development server
npm run dev

# Run unit and integration tests (Vitest)
npm test

# Run ESLint check
npm run lint

# Create production build
npm run build

# Start production server
npm start
```

### Applying Supabase Database Migrations

LabDraft uses 14 Supabase SQL migrations located in `supabase/migrations/`.

To apply migrations to your remote Supabase project:
```bash
npx supabase db push
```

To test migrations locally against an isolated WASM Postgres database engine:
```bash
npm run test:db
```

For full database details and RLS rules, see [`docs/DATABASE.md`](docs/DATABASE.md).

### Reproducing the v2.0.3 review PDFs

Install a JDK and Python with Pillow, then run `npx tsx scripts/generate-daa-regression.ts`.
The script compiles and runs `scripts/fixtures/AlgorithmLab.java`, checks its
20-line output, renders the three flowcharts, and writes the PDF under
`output/pdf/`. Set `DAA_PYTHON` when the Python with Pillow is not on `PATH`.
`output/` and `tmp/` are ignored review/build artifacts, not release assets.

Run `npx tsx scripts/generate-mfw-regression.ts` to build the safe deterministic
10-practical Metasploit-workshop regression manual. It makes no network or
offensive-security request and labels every transcript unverified. Run
`npx tsx scripts/generate-bulk-reservation-regression.ts` to build the 10-slot
PDF/DOCX partial-export fixture with failed slots 2 and 5 reserved in place. Run
`npx tsx scripts/benchmark-pdf-export.ts` for the machine-local 10-practical
PDF responsiveness benchmark.

---

## Project Structure

```
LabDraft/
├── app/               # Next.js 14 App Router pages, auth routes, and API endpoints
├── components/        # React UI components (shell, generator, auth, dashboard, ui)
├── docs/              # Comprehensive technical documentation & architectural guides
├── hooks/             # Custom React hooks (generation state machines, bulk queues, auth)
├── lib/               # Domain logic (AI Gateway, screenshot skins, exports, subjects)
├── public/            # Static branding assets, icons, and favicons
├── scripts/           # Manual provider checks and reproducible DAA PDF fixture
├── supabase/          # Postgres migrations (001-014), rollbacks, and test harness
├── tests/             # Vitest unit and integration test suite
└── middleware.ts      # Next.js session refresh and cache invalidation middleware
```

---

## Documentation

Full documentation is available in the [`docs/`](docs/) directory:

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — System architecture, gateway pipeline, and API reference.
- [`docs/DATABASE.md`](docs/DATABASE.md) — Database ER diagram, 14 migrations, and RLS security model.
- [`docs/FEATURES.md`](docs/FEATURES.md) — Detailed feature specifications.
- [`docs/KNOWN_ISSUES.md`](docs/KNOWN_ISSUES.md) — Accepted design constraints and limitations.
- [`docs/BUGS.md`](docs/BUGS.md) — Historical bug log and resolutions.
- [`docs/ROADMAP.md`](docs/ROADMAP.md) — Future product roadmap.
- [`docs/README.md`](docs/README.md) — Documentation index.
- [`docs/releases/v2.0.3.md`](docs/releases/v2.0.3.md) — Current release record and local DAA correction audit.

---

## License & Credits

LabDraft is created and maintained by **kaizunLabs**.
All rights reserved. Built with Next.js, Supabase, and Tailwind CSS.
