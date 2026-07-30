import Link from "next/link";
import type { Metadata } from "next";

/**
 * Terminal state for a sign-in link that could not be completed.
 *
 * This is infrastructure, not sign-in UI: it contains no auth controls, no
 * provider buttons and no form. It exists because /auth/callback and
 * /auth/confirm need somewhere to send a failure — without it a mistyped or
 * expired link would render a bare 404, which reads as a broken site rather
 * than an expired link. The actual sign-in surface arrives in Phase 3.
 *
 * The `reason` parameter is untrusted, so it is used only to *look up* a
 * fixed message. Nothing from the URL is ever rendered, which keeps this page
 * from becoming a reflected-content sink, and the messages themselves are
 * deliberately vague about whether an account exists.
 */

export const metadata: Metadata = {
  title: "Sign-in link problem",
  robots: { index: false, follow: false }
};

const MESSAGES: Record<string, string> = {
  provider_denied:
    "The sign-in was cancelled or refused by the provider. You can close this page and try again.",
  missing_code:
    "This sign-in link looks incomplete. It may have been cut short by your email client — try opening it again from the original message.",
  exchange_failed:
    "We could not complete the sign-in. The link may have already been used, or it may have expired.",
  link_expired: "This sign-in link has expired or has already been used. Please request a new one."
};

const FALLBACK_MESSAGE = "We could not complete the sign-in. Please try again.";

export default function AuthCodeErrorPage({
  searchParams
}: {
  searchParams: { reason?: string };
}) {
  const message = MESSAGES[searchParams.reason ?? ""] ?? FALLBACK_MESSAGE;

  return (
    <main className="page-fade-in mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-6 py-16 text-center">
      <p className="section-kicker">— Sign-in</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-ld-text">
        That link didn&apos;t work
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-ld-text2">{message}</p>
      <p className="mt-3 text-sm leading-relaxed text-ld-text2">
        Generating practicals, Code Studio and exports all work without an account, so you can carry
        on in the meantime.
      </p>
      <Link href="/" className="btn-ld-primary mt-8">
        Back to home
      </Link>
    </main>
  );
}
