# LabDraft — Known Issues & Limitations

Last Updated: 2026-10-16

Not bugs — accepted constraints of the current design. These stay listed until solved.

---

## AI & Generation

- AI output formatting is occasionally inconsistent across runs for the same input; only one retry is attempted per request.
- The whole request must finish inside the 60s serverless budget (`maxDuration = 60`, 55s hard call ceiling). Long practicals with many sections can hit the deadline.
- Model quality is bound to the approved production models. With `AI_ALLOW_PAID_MODELS=false` (the default), non-allowlisted `AI_MODEL` and provider-specific overrides are ignored.
- For supported single-language Engineering Code + Output requests, a configured Piston sandbox executes generated code and replaces expected output with captured stdout. Without it, the output is labeled unverified; execution is not a proof of algorithmic correctness. Other generation paths and Code Studio retain their own execution/simulation boundaries.
- Auto-generated tool skins and figures are plausible reconstructions from model-supplied data, not real captures or measured readings — they should not be presented as genuine tool output or actual experimental results.
- AI-authored SVG diagrams vary in quality: the model may mislabel or over-simplify an apparatus. Every diagram should be checked before a manual is submitted.
- Figure placement and figure-kind choice are the model's judgement calls; the prompt ties the kind to the program type, but it can still omit a useful figure or pick a neighbouring section.
- A multi-algorithm subsets/permutations/N-Queens practical must use matching algorithm-specific diagram labels. This structural check does not prove the flowchart arrows or explanations are semantically correct; diagrams still need human review before submission.
- Deterministic tool/evidence checks intentionally target demonstrable contradictions; they do not prove that arbitrary AI-authored procedures are correct, safe, or successful. Offensive-security exercises still require an isolated authorized lab and real independently collected evidence.

---

## AI Providers & Bulk Modes

- **Accurate vs. Fast Mode Trade-off**:
  - **Accurate Mode**: Processes practicals sequentially using a single AI provider. Ensures a uniform authorial voice and structure across an entire manual, but takes longer for large batches.
  - **Fast Mode**: Fans out generation across multiple providers simultaneously (up to 3 in flight). Significantly reduces wait time, but authorial voice and styling nuances may vary slightly between practicals within the same manual due to different underlying models.
- **Provider Quota & Health**:
  - Production routing is Groq `openai/gpt-oss-120b` → Gemini `gemini-3.8-flash` → OpenRouter `cohere/north-mini-code:free`. NVIDIA is diagnostic-only.
  - Free-tier quotas are finite. If all three approved providers are exhausted or unavailable, generation intentionally returns a temporary-capacity error instead of selecting a paid model.
  - Groq and Gemini model IDs are available on free tiers but are not intrinsically zero-price routes on billing-enabled accounts. Production credentials must be attached to free-tier/no-billing projects (and provider-side spend controls should remain enabled); the code-level allowlist prevents paid model substitution but cannot change an account's billing plan.
  - Fallback output quality varies by provider. OpenRouter's free route may be unavailable or return malformed structured output; the gateway cools it rather than switching to the paid equivalent.
  - Quota-vs-burst 429 detection is heuristic and errs toward the short cooldown to avoid mis-parking a healthy provider.
  - Provider health state is in-memory and per-serverless-instance. A cold instance re-learns health on its first request.
  - Run `npm run ai:check` manually to make one sanitized structured-output probe per configured provider. It is intentionally excluded from builds and normal unit tests.

---

## Execution Sandbox

- Real code execution is off by default. The public emkc.org Piston API is whitelist-only, so a self-hosted instance is required via `PISTON_URL`; otherwise output is AI-simulated.
- Sandbox coverage is limited to Python, C, C++, Java, and Bash.
- The reviewed DAA PDF used a local JDK and captured stdout; it does not demonstrate that a Piston endpoint is configured on Vercel. Its terminal panel is styled output, not a literal shell screenshot.

---

## Exports

- Certificate and Index front matter are implemented for PDF only, not DOCX.
- The local DAA review PDF has blank student, department, academic-year, and submission-date fields until the user supplies them. These fields are optional in the app and are stored with local branding; they are not a Supabase schema change.
- PDF generation is fully client-side (`jspdf`). Combined Engineering export yields after each slot in both measurement and render passes and the reusable raster cache is capped, but very large manuals and their required screenshot map can still be memory-heavy on low-end devices.
- Temporary screenshot uploads are session-only and are lost on page reload. Saving a practical preserves its structured result and figure specs, not uploaded screenshot files.
- Automatic figure rendering can fail on browsers that block or exhaust canvas resources. The UI reports the failed count; PDF/DOCX omit those figures instead of inserting unfinished placeholders.
- Failed bulk practicals use a deterministic 1–5 page reservation based on requested sections, environment/figures, and the successful items' typical PDF footprint. It preserves structure but cannot predict the exact length of a later manual or retried result; rebuilding the export recalculates all later PDF index page numbers. DOCX preserves the ordered slots and reserved page breaks but still lacks PDF-style index/front-matter parity.

---

## State, Accounts & Local Storage

- Authenticated users can save practicals to the cloud via Supabase. Guest users rely on browser `localStorage` for branding and section preferences.
- Custom user subjects created without an account are stored in `localStorage` only; account sync for custom subjects remains planned for a future release.
- Completed bulk-generation output is deliberately session-only and is not restored after a page reload. This prevents an unrelated previous run from appearing as current output; form input restoration is handled separately.
- Usage counters on the homepage are per-browser local statistics, not platform-wide metrics.
- Durable account accounting requires the server-only `SUPABASE_SERVICE_ROLE_KEY`. It was absent from the inspected local environment during v2.0.7 verification. The product displays unavailable account usage instead of presenting an unverified zero until that server-only credential is configured and verified.

---

## Supabase Operations

- The deployed/local project reference is `vccygiaisrdbrzboehay`; it is the only project exposed by the connected account. The former `user_role already exists` Preview failure was a production migration-history mismatch: the schema matched all 14 repository migrations while the tracking table was empty. v2.0.3 marked only those timestamps applied and rebased the Git branch; no migration SQL or application data was changed.
- Migration 015 adds ten global catalog rows. The application ships the same entries in its static catalog, but the migration must be applied through the approved Supabase migration pipeline to keep database-backed search and subject selection in sync.
- Current security advisors warn that `public.handle_new_user()` and `public.rls_auto_enable()` are `SECURITY DEFINER` functions executable by `anon`/`authenticated`, and that leaked-password protection is disabled. Performance advisors also report unindexed foreign keys, unused indexes, and multiple permissive policies. These require the separately reviewed work in [GitHub issue #2](https://github.com/KaizunLabs/LabDraft/issues/2); v2.0.3 did not change schema, grants, RLS, Auth settings, or application rows.

---

## Abuse Control

- Without `UPSTASH_REDIS_REST_URL`/`TOKEN` (or Vercel KV), rate limits and the daily spend budget are per-serverless-instance and reset when an instance recycles. For a high-traffic launch, connect the store and set `AI_REQUIRE_DISTRIBUTED_LIMITS=true`; generation then returns 503 if shared controls become unavailable.
- Burst and concurrency limiting is IP-based, so shared networks (campus Wi-Fi, NAT) share those ceilings even when the signed device cookie separates guest daily allowances. This is a capacity and fairness constraint for campus traffic.
- No production load test or provider quota reservation establishes a thousands-of-simultaneous-AI-requests capacity. Free AI provider limits and the global daily request budget are independent ceilings, even if Vercel scales web requests.
- The current dependency audit still reports high/moderate transitive advisories. Direct `adm-zip` was updated, but remaining issues need package-by-package review; an audit count alone does not prove exploitability through LabDraft.

---

## UX

- The homepage, shared header, feedback form, and product cards are optimized for compact phones and tablets. Complex bulk editors and multi-step workstation action bars still need a dedicated narrow-screen pass.
- Email contact links open Gmail's web compose to avoid broken `mailto:` handlers on desktop machines without mail clients configured.
- Feedback form opens a prefilled email compose; no direct server database logging is performed.
