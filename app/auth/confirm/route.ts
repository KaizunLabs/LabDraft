import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/server";
import { buildRedirectUrl } from "@/lib/supabase/safe-redirect";
import { SITE_URL } from "@/lib/site-config";

/**
 * Email one-time-token confirmation — magic links, email verification,
 * recovery and email-change links.
 *
 * This is the sibling of /auth/callback. Which of the two a link arrives at
 * depends on how the Supabase email template is written:
 *
 *   - templates using the default `{{ .ConfirmationURL }}` bounce through
 *     Supabase's own verify endpoint and come back with `?code=`, handled by
 *     /auth/callback;
 *   - templates using `{{ .TokenHash }}` come straight here with
 *     `?token_hash=&type=`, handled by `verifyOtp` below.
 *
 * Both are implemented so magic link and email verification work whichever
 * template style is configured, rather than failing in a way that looks like
 * a broken email.
 *
 * Session fixation: like the code exchange, `verifyOtp` issues a fresh token
 * pair and replaces the auth cookies, so any session the browser held before
 * following the link is discarded at the point privilege is granted. The
 * token hash is single-use — a link that has already been followed cannot
 * mint a second session.
 */

export const dynamic = "force-dynamic";

/**
 * Only the types that are safe to accept from a link. `type` arrives in the
 * URL and is therefore untrusted, so it is checked against this list rather
 * than passed through — an unexpected value must not reach verifyOtp.
 */
const ALLOWED_OTP_TYPES: readonly EmailOtpType[] = [
  "email",
  "magiclink",
  "signup",
  "invite",
  "recovery",
  "email_change"
];

function parseOtpType(value: string | null): EmailOtpType | null {
  if (!value) return null;
  return (ALLOWED_OTP_TYPES as readonly string[]).includes(value) ? (value as EmailOtpType) : null;
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const isDevelopment = process.env.NODE_ENV === "development";

  const redirectTo = (path: string) =>
    NextResponse.redirect(buildRedirectUrl(path, SITE_URL, url.origin, isDevelopment));

  const tokenHash = url.searchParams.get("token_hash");
  const type = parseOtpType(url.searchParams.get("type"));

  if (!tokenHash || !type) {
    return redirectTo("/auth/auth-code-error?reason=missing_code");
  }

  let supabase: Awaited<ReturnType<typeof createClient>>;
  try {
    supabase = await createClient();
  } catch (err) {
    console.error("[LabDraft Auth] Supabase is not configured; cannot confirm token.", err);
    return redirectTo("/auth/auth-code-error?reason=exchange_failed");
  }

  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) {
    // Almost always an expired or already-used link. The message is logged
    // rather than shown, since it can hint at whether an account exists.
    console.error(`[LabDraft Auth] OTP verification failed: ${error.message}`);
    return redirectTo("/auth/auth-code-error?reason=link_expired");
  }

  const nextParam = url.searchParams.get("next");
  const target = nextParam && nextParam !== "/" ? nextParam : "/dashboard";
  return redirectTo(target);
}
