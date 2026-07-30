/**
 * Next.js startup hook. Runs once per server runtime before any request is
 * handled (enabled via `experimental.instrumentationHook` in next.config.mjs).
 */
export async function register() {
  // Reports which AI providers are usable and warns about any missing keys.
  //
  // Deliberately does NOT throw. This previously hard-failed when
  // GROQ_API_KEY was absent, which took the entire site down — including
  // static pages and every non-AI feature — for what is really a
  // partial-capability problem. With a provider registry and automatic
  // failover, a missing key now disables just that one provider; if none are
  // configured, the AI routes return their normal handled failure and the
  // rest of the app keeps working.
  const { validateAiEnvironment } = await import("@/lib/ai/env");
  validateAiEnvironment();

  // Same contract for Supabase: a missing key disables accounts and nothing
  // else, so this warns rather than throws.
  //
  // The one case it escalates to CRITICAL is a *secret* key sitting in a
  // NEXT_PUBLIC_ variable. That value is inlined into the client bundle and
  // served to every visitor, and a service-role key bypasses Row Level
  // Security entirely — so it is a full database compromise, not a
  // misconfiguration. Boot is the only place that check is guaranteed to run
  // before the key can be handed out, which is why it lives here.
  const { validateSupabaseEnvironment } = await import("@/lib/supabase/env");
  validateSupabaseEnvironment();
}
