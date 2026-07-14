# LabDraft

LabDraft helps students generate structured lab manuals for practicals using AI, and download the result as a PDF or Word (DOCX) document.

## Features

- **Single & bulk generation** — generate one practical or a whole manual (up to 20 practicals) at once.
- **Flexible input** — type aims one by one, paste free-form text, or upload a document. Supported uploads: PDF, DOCX, DOC, PPTX, PPT, XLSX, CSV, TXT, RTF, Markdown, ODT (max 10 MB).
- **Exports** — per-practical PDF/DOCX, or a combined manual with cover page and index.
- **Code Studio** — generate code from a prompt, or simulate its output. If you configure `PISTON_URL`, Python, C, C++, Java, and Bash run for real in a [Piston](https://github.com/engineer-man/piston) sandbox; otherwise output is AI-simulated and labeled as such.
- **Resilient bulk runs** — partial results are kept and saved locally, failed practicals can be retried, and runs can be cancelled.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure the environment:
   ```bash
   cp .env.example .env.local
   ```
   Then set `GROQ_API_KEY` in `.env.local` (get one at https://console.groq.com/keys).
   Optional: `GROQ_MODEL` to override the model, `PISTON_URL` to self-host code execution.
3. Run the dev server:
   ```bash
   npm run dev
   ```
4. Open:
   - `http://localhost:3000`

## Testing

```bash
npm test
```

## Deployment notes

- API routes export `maxDuration = 60`; make sure your host allows function durations ≥ 30s.
- Rate limiting is in-memory per server instance. For multi-instance/serverless deployments, put a shared store (e.g. Upstash Redis) or platform-level rate limiting in front.
