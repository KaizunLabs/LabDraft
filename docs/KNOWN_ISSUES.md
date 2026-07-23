# LabDraft — Known Issues & Limitations

Not bugs — accepted constraints of the current design. These stay listed until solved.

## AI / Generation

- AI output formatting is occasionally inconsistent across runs for the same input;
  only one retry is attempted per request.
- The whole request must finish inside the 60s serverless budget (`maxDuration = 60`,
  55s hard call ceiling). Long practicals with many sections can hit the deadline.
- Model quality is bound to whatever Groq serves for `llama-3.3-70b-versatile`;
  switching models via `AI_MODEL` may break the latency budget.
- Generated code and outputs are AI-produced and are not verified for correctness
  unless the Piston sandbox is enabled.
- Auto-generated tool skins and figures are plausible reconstructions from model-supplied
  data, not real captures or measured readings — they should not be presented as genuine
  tool output or actual experimental results.
- AI-authored SVG diagrams vary in quality: the model may mislabel or over-simplify an
  apparatus. Every diagram should be checked before a manual is submitted.
- Figure placement and figure-kind choice are the model's judgement calls; the prompt
  now ties the kind to the program type, but it can still omit a useful figure or pick
  a neighbouring section.
- The quality floor for SVG figures (conventional symbols, mandatory labels) is enforced
  by prompt instruction only — it cannot be validated programmatically, so diagrams
  should still be checked before submission.

## AI Providers

- The Gemini key's free-tier quota is currently exhausted (HTTP 429
  `RESOURCE_EXHAUSTED` on `gemini-2.0-flash` and `-flash-lite`; `gemini-2.5-flash`
  and `gemini-flash-latest` return 403 for this project). The integration itself is
  correct — the gateway classifies the 429 and fails over — but Gemini will not serve
  traffic until the quota resets or billing is enabled.
- NVIDIA's `meta/llama-3.3-70b-instruct` is listed by `/v1/models` but hangs
  indefinitely on this account tier (verified: no response in 60s via plain curl).
  Config pins `meta/llama-3.1-70b-instruct` instead, which answers in under a second
  once warm. First call after idle can still take ~20s (cold start).
- Fallback output quality varies by provider. OpenRouter's `llama-3.3-70b-instruct` was
  observed failing the strict JSON schema on `parse-practicals` twice in a row (returning
  a 502) where Groq's `llama-3.3-70b-versatile` succeeded on the same prompt. Failover
  preserves availability, not identical output quality.
- Bulk work-splitting is adaptive, not unconditional: a large job stays on the primary
  while it is healthy (for a consistent authorial voice) and only fans out across
  providers once the primary starts cooling. Set PREFER_SINGLE_MODEL_WHEN_HEALTHY=false
  to fan out immediately for any job at/above BULK_DISTRIBUTE_THRESHOLD.
- A fanned-out manual can read slightly inconsistently between practicals, because
  different models write with different voice. This is a deliberate trade for
  availability, made only when the primary is already unable to serve the job.
- Quota-vs-burst 429 detection is heuristic (providers do not distinguish them in a
  machine-readable way) and errs toward the SHORT cooldown, since mis-parking a healthy
  provider for 20 minutes is worse than re-probing a dead one.
- None of this creates quota. With only free tiers, heavy use can still exhaust every
  provider at once and reach the graceful "temporarily unavailable" state. The durable
  fix is upgrading the primary fast provider (Groq Dev tier) so the pool rarely fans out.
- Provider health state is in-memory and therefore per-serverless-instance, like the
  rate-limit fallback. A cold instance re-learns health on its first request.
- Failover consumes the route's 60s budget: if an early provider burns most of it,
  later providers are skipped rather than started and lost to the deadline.

## Execution

- Real code execution is off by default. The public emkc.org Piston API is whitelist-only
  (as of 2026-02), so a self-hosted instance is required; otherwise output is AI-simulated.
- Sandbox coverage is limited to Python, C, C++, Java and Bash.

## Exports

- Certificate and Index front matter are implemented for PDF only, not DOCX.
- PDF generation is fully client-side, so very large bulk manuals (many practicals plus
  screenshots) are memory-heavy and slow on low-end devices.
- Screenshots are session-only and are lost on page reload — they are deliberately not
  persisted to localStorage because of quota limits.

## State & Persistence

- No accounts and no server-side storage: branding, section preferences and usage stats
  live in localStorage and do not follow the user across browsers or devices.
- Usage stats on the homepage are per-browser counters, not real platform-wide numbers.

## Abuse Control

- Without `UPSTASH_REDIS_REST_URL`/`TOKEN` (or Vercel KV), rate limits and the daily spend
  budget are per-serverless-instance and reset when an instance recycles.
- Rate limiting is IP-based, so shared networks (campus Wi-Fi, NAT) share one quota.

## UX

- Mobile layout still needs an optimization pass, particularly the stepper and the
  bulk editors.
- Email links open Gmail's web compose. This is reliable on machines with no desktop
  mail client (the reason `mailto:` was dropped), but users who use a different provider
  must be signed in to Gmail or copy the address manually.
- Feedback is still not recorded anywhere: the user has to press Send in Gmail, and
  nothing reaches the project if they don't.
- The custom cursor and heavy motion effects have no reduced-motion escape hatch
  verified end to end. **Needs Verification.**
