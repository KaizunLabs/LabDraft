import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { buildRedirectUrl } from "@/lib/supabase/safe-redirect";
import { SITE_URL } from "@/lib/site-config";

/**
 * PKCE authorization-code callback.
 *
 * Every sign-in method lands here: OAuth (Google, GitHub), magic link, and
 * email confirmation. The provider redirects back with a one-time `?code=`,
 * which is exchanged server-side for a session.
 *
 * Why the exchange happens on the server: the PKCE code verifier was written
 * by the browser client into an httpOnly cookie, so only the server can read
 * it. An intercepted authorization code is therefore useless on its own — it
 * cannot be redeemed without the verifier, which never leaves this origin and
 * is never exposed to JavaScript. That property is the entire reason
 * requirement 2 pins PKCE.
 *
 * Session fixation: `exchangeCodeForSession` mints a brand-new access/refresh
 * token pair and overwrites the auth cookies wholesale — it does not merge
 * into or extend whatever session the browser arrived with. A session
 * identifier planted before sign-in is therefore discarded at the moment
 * privilege is granted, which is the regeneration property required. The
 * verifier cookie is single-use and cleared by the same call, so a replayed
 * callback URL cannot mint a second session.
 *
 * Failures never explain themselves in the URL beyond a coarse reason code.
 * Provider error strings can carry account-existence hints and internal
 * detail, so they are logged server-side and not reflected to the browser.
 */

export const dynamic = "force-dynamic";

type FailureReason = "provider_denied" | "signups_disabled" | "missing_code" | "exchange_failed";

/**
 * Supabase's documented signal for "this instance isn't accepting new
 * accounts right now" (see supabase/auth#1677): `error=access_denied` with
 * an `error_description` containing this phrase, for both OAuth and magic
 * links. This is a project-wide policy, not a fact about the one email that
 * tried — so it is safe to name specifically (unlike "does this email have
 * an account", which the vague provider_denied message exists to avoid
 * turning into an oracle).
 */
function isSignupsDisabledError(errorDescription: string | null): boolean {
  return errorDescription !== null && /sign-?ups?\s*(?:are\s*)?not allowed/i.test(errorDescription);
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const isDevelopment = process.env.NODE_ENV === "development";

  /**
   * All redirects are built through buildRedirectUrl, so the destination is
   * always "trusted origin + proven-internal path". The origin comes from the
   * canonical SITE_URL in production rather than the request's Host header,
   * which a client controls.
   */
  const redirectTo = (path: string) =>
    NextResponse.redirect(buildRedirectUrl(path, SITE_URL, url.origin, isDevelopment));

  const fail = (reason: FailureReason) => redirectTo(`/auth/auth-code-error?reason=${reason}`);

  // The provider itself refused — user cancelled the consent screen, app is
  // misconfigured, account is blocked, or (see isSignupsDisabledError above)
  // this project isn't accepting new accounts. `error_description` is never
  // reflected to the browser verbatim — only matched against the one known,
  // safe-to-disclose pattern above.
  const providerError = url.searchParams.get("error");
  if (providerError) {
    const errorDescription = url.searchParams.get("error_description");
    console.error(
      `[LabDraft Auth Callback] OAuth provider returned an error: ${providerError} ` +
        `(${url.searchParams.get("error_code") ?? "no code"}) ${errorDescription ?? ""}`
    );
    return fail(isSignupsDisabledError(errorDescription) ? "signups_disabled" : "provider_denied");
  }

  const code = url.searchParams.get("code");
  if (!code) {
    // Someone hit /auth/callback directly, or a link was truncated.
    return fail("missing_code");
  }

  let supabase: ReturnType<typeof createClient>;
  try {
    supabase = createClient();
  } catch (err) {
    console.error("[LabDraft Auth Callback] Supabase client creation failed:", err instanceof Error ? err.message : String(err));
    return fail("exchange_failed");
  }

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    // Expected causes: an expired or already-redeemed code, or a verifier
    // cookie that no longer matches (different browser, cleared storage).
    console.error(`[LabDraft Auth Callback] Code exchange failed: status=${error.status ?? "unknown"} message=${error.message}`);
    return fail("exchange_failed");
  }

  const nextParam = url.searchParams.get("next");
  const target = nextParam && nextParam !== "/" ? nextParam : "/dashboard";
  return redirectTo(target);
}
