# LabDraft — Known Issues & Limitations

Last Updated: 2026-08-08

Not bugs — accepted constraints of the current design. These stay listed until solved.

---

## AI & Generation

- AI output formatting is occasionally inconsistent across runs for the same input; only one retry is attempted per request.
- The whole request must finish inside the 60s serverless budget (`maxDuration = 60`, 55s hard call ceiling). Long practicals with many sections can hit the deadline.
- Model quality is bound to whatever Groq serves for `llama-3.3-70b-versatile`; switching models via `AI_MODEL` may break the latency budget.
- Generated code and outputs are AI-produced and are not verified for correctness unless the Piston sandbox is enabled.
- Auto-generated tool skins and figures are plausible reconstructions from model-supplied data, not real captures or measured readings — they should not be presented as genuine tool output or actual experimental results.
- AI-authored SVG diagrams vary in quality: the model may mislabel or over-simplify an apparatus. Every diagram should be checked before a manual is submitted.
- Figure placement and figure-kind choice are the model's judgement calls; the prompt ties the kind to the program type, but it can still omit a useful figure or pick a neighbouring section.
- The quality floor for SVG figures (conventional symbols, mandatory labels) is enforced by prompt instruction only — it cannot be validated programmatically, so diagrams should still be checked before submission.

---

## AI Providers & Bulk Modes

- **Accurate vs. Fast Mode Trade-off**:
  - **Accurate Mode**: Processes practicals sequentially using a single AI provider. Ensures a uniform authorial voice and structure across an entire manual, but takes longer for large batches.
  - **Fast Mode**: Fans out generation across multiple providers simultaneously (up to 3 in flight). Significantly reduces wait time, but authorial voice and styling nuances may vary slightly between practicals within the same manual due to different underlying models.
- **Provider Quota & Health**:
  - The Gemini key's free-tier quota is currently exhausted (`RESOURCE_EXHAUSTED` on `gemini-2.0-flash`). The integration itself is correct — the gateway classifies the 429 and fails over — but Gemini will not serve traffic until quota resets or billing is enabled.
  - NVIDIA's `meta/llama-3.3-70b-instruct` hangs indefinitely on this account tier. Config pins `meta/llama-3.1-70b-instruct` instead, which answers in under a second once warm. First call after idle can take ~20s (cold start).
  - Fallback output quality varies by provider. OpenRouter's `llama-3.3-70b-instruct` was observed failing the strict JSON schema on `parse-practicals` twice in a row (returning 502) where Groq's `llama-3.3-70b-versatile` succeeded on the same prompt. Failover preserves availability, not identical output quality.
  - Quota-vs-burst 429 detection is heuristic and errs toward the short cooldown to avoid mis-parking a healthy provider.
  - Provider health state is in-memory and per-serverless-instance. A cold instance re-learns health on its first request.

---

## Execution Sandbox

- Real code execution is off by default. The public emkc.org Piston API is whitelist-only, so a self-hosted instance is required via `PISTON_URL`; otherwise output is AI-simulated.
- Sandbox coverage is limited to Python, C, C++, Java, and Bash.

---

## Exports

- Certificate and Index front matter are implemented for PDF only, not DOCX.
- PDF generation is fully client-side (`jspdf`), so very large bulk manuals (many practicals plus screenshots) are memory-heavy and slow on low-end devices.
- Temporary screenshot uploads are session-only and are lost on page reload unless the practical is saved to the user's Supabase library.

---

## State, Accounts & Local Storage

- Authenticated users can save practicals to the cloud via Supabase. Guest users rely on browser `localStorage` for branding and section preferences.
- Custom user subjects created without an account are stored in `localStorage` only; account sync for custom subjects is planned for v2.0.1.
- Usage counters on the homepage are per-browser local statistics, not platform-wide metrics.

---

## Abuse Control

- Without `UPSTASH_REDIS_REST_URL`/`TOKEN` (or Vercel KV), rate limits and the daily spend budget are per-serverless-instance and reset when an instance recycles.
- Rate limiting is IP-based, so shared networks (campus Wi-Fi, NAT) share one quota.

---

## UX

- Mobile layout optimization pass is pending for complex bulk editors and multi-step forms.
- Email contact links open Gmail's web compose to avoid broken `mailto:` handlers on desktop machines without mail clients configured.
- Feedback form opens a prefilled email compose; no direct server database logging is performed.
