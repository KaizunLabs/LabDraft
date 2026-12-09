import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

import { getPublicSupabaseConfig } from "./env";

/**
 * Session refresh for Next.js middleware.
 *
 * Access tokens are short-lived. Without something refreshing them on each
 * navigation, a signed-in user is silently logged out roughly an hour after
 * signing in, and Server Components — which cannot write cookies — have no
 * way to renew them. Middleware is the only place in the request lifecycle
 * that can both read the incoming cookies and write refreshed ones onto a
 * real response, which is why this exists.
 *
 * Three properties matter here, in order of how easy they are to break:
 *
 *   1. **The response object is load-bearing.** `createServerClient` writes
 *      refreshed cookies onto the exact NextResponse instance built in
 *      `setAll`. Returning a *different* response — even an identical-looking
 *      `NextResponse.next()` — silently drops those cookies, and the symptom
 *      is a user who appears to be logged out at random intervals. Callers
 *      must mutate the returned response, never replace it.
 *   2. **`getUser()`, not `getSession()`.** getSession() decodes whatever the
 *      cookie says without verifying it, so a forged cookie satisfies it.
 *      getUser() revalidates the JWT against the auth server. Calling it here
 *      is also what actually triggers the refresh.
 *   3. **It must never throw.** This runs on every matched request including
 *      every guest page view. An unconfigured project, or Supabase being
 *      unreachable, has to degrade to "not signed in" rather than take the
 *      site down. Guest generation, Code Studio and exports do not depend on
 *      auth and must keep working regardless.
 */

/**
 * A PKCE verifier can be present before a session exists. Preserve it through
 * the Kaizun consent redirect so the callback can exchange the code.
 */
const SUPABASE_SESSION_COOKIE = /^sb-[a-z0-9-]+-auth-token(?:\.\d+)?$/;

/** True when the request carries anything that could be a Supabase session. */
function hasSupabaseAuthCookie(request: NextRequest): boolean {
  return request.cookies.getAll().some((cookie) => SUPABASE_SESSION_COOKIE.test(cookie.name));
}

/**
 * Refreshes the Supabase session if one is present, and returns the response
 * that carries any updated cookies.
 *
 * Anonymous visitors are short-circuited before the client is even
 * constructed: with no `sb-` cookie there is no session to refresh, so
 * calling the auth server would add a network round trip to every guest page
 * view for no result. Guests are the majority of traffic on LabDraft and this
 * keeps their page loads exactly as fast as they were before auth existed.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });

  const config = getPublicSupabaseConfig();
  if (!config) return response;
  if (!hasSupabaseAuthCookie(request)) return response;

  const supabase = createServerClient(config.url, config.anonKey, {
    auth: {
      // Pinned deliberately — see lib/supabase/client.ts. The flow type must
      // match across every client or the code exchange fails.
      flowType: "pkce"
    },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        // Update the request copy first so anything downstream in this same
        // middleware pass sees the new values...
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        // ...then rebuild the response around the updated request and write
        // the cookies onto it. This reassignment is why the caller must use
        // the returned object rather than one it created itself.
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      }
    }
  });

  try {
    const { error } = await supabase.auth.getUser();

    if (error) {
      // The session is invalid — the refresh token was revoked (global
      // sign-out from another device), rotated out from under this browser,
      // or the access token expired and the refresh failed.
      //
      // auth-js internally fires a SIGNED_OUT event that clears cookies via
      // setAll *only* when the access token is also expired. During the
      // window where the access token is still technically valid (up to ~1h
      // after revocation), auth-js preserves the session and no SIGNED_OUT
      // fires. Without the explicit clearing below, the stale sb-* cookies
      // survive on the response, the browser retains them, and the client
      // shell shows "signed in" while Server Components (which independently
      // call getUser and see the error) redirect to /auth/login.
      //
      // Clearing here closes that window: the very first navigation after
      // the session becomes invalid removes the cookies, regardless of
      // whether auth-js's internal heuristics already did so.
      //
      // Security note: no token values are logged; only the presence of the
      // error drives the clearing decision.
      for (const cookie of request.cookies.getAll()) {
        if (SUPABASE_SESSION_COOKIE.test(cookie.name)) {
          response.cookies.delete(cookie.name);
        }
      }
    }
  } catch {
    // Network failure, DNS problem, Supabase outage. Degrade to "no session"
    // rather than failing the page. Deliberately not logged: this runs on
    // every request, and an outage would flood the logs with identical lines.
  }

  return response;
}
