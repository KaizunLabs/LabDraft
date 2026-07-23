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
}
