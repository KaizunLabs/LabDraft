import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { buildRedirectUrl } from "@/lib/supabase/safe-redirect";
import { SITE_URL } from "@/lib/site-config";

/**
 * Sign-out endpoint.
 *
 * **POST only, deliberately.** A GET sign-out is triggerable by anything that
 * can cause the browser to issue a request — an `<img src>` in a comment, a
 * link prefetch, a crawler following an href. That is a nuisance-grade CSRF
 * that logs users out unpredictably, and it is avoided entirely by refusing
 * the method.
 *
 * **Global revocation.** `signOut({ scope: "global" })` invalidates every
 * refresh token for the account, not just this browser's. A local sign-out
 * only clears cookies here, leaving a stolen refresh token usable elsewhere —
 * which defeats the purpose of signing out after suspecting compromise, and
 * leaves a fixated session alive on another device.
 *
 * **Origin check** as defence in depth. Supabase's auth cookies are SameSite
 * by default, so a cross-site POST would not carry a session and the call
 * would be a no-op anyway; the explicit check means that protection does not
 * silently depend on a cookie attribute set elsewhere. A missing Origin
 * header is allowed, since not every legitimate client sends one.
 */

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const url = new URL(request.url);
  const isDevelopment = process.env.NODE_ENV === "development";

  const origin = request.headers.get("origin");
  if (origin) {
    const allowed = isDevelopment ? url.origin : SITE_URL;
    let originMatches = false;
    try {
      originMatches = new URL(origin).origin === new URL(allowed).origin;
    } catch {
      originMatches = false;
    }
    if (!originMatches) {
      return NextResponse.json({ error: "Invalid request." }, { status: 403 });
    }
  }

  try {
    const supabase = await createClient();
    // Only attempt revocation when a verified session actually exists —
    // getUser() rather than getSession(), consistent with the rest of the
    // auth surface.
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      await supabase.auth.signOut({ scope: "global" });
    }
  } catch (err) {
    // Sign-out must never leave the user stuck on an error page. Cookies are
    // cleared by the response regardless, so the browser ends up signed out
    // locally even if revocation failed upstream.
    console.error("[LabDraft Auth] Sign-out failed:", err);
  }

  // 303 forces the follow-up request to be a GET, so the browser does not
  // attempt to re-POST to the destination.
  return NextResponse.redirect(buildRedirectUrl("/", SITE_URL, url.origin, isDevelopment), 303);
}
