"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { sessionLabel, useAuthSession } from "@/components/auth/useAuthSession";
import { SignOut } from "@/lib/icons";

/**
 * The header's session slot.
 *
 * Reads useAuthSession() — the same hook AuthNavButton uses — so there is
 * still exactly one client-side session implementation in the app. This file
 * is presentation only: no cookie probe, no token handling, no sign-out logic
 * of its own.
 *
 * Every state occupies the SAME fixed width, including the pre-resolution
 * placeholder. The session resolves after paint, and without a reserved slot
 * the theme toggle and the primary button beside it would jump sideways the
 * moment it lands — the exact reflow this header exists to prevent.
 */
export default function HeaderAuthLink() {
  const pathname = usePathname();
  const { user, ready, signingOut, signOut } = useAuthSession();

  // One width for all three states. Wide enough for "Sign in" and for a
  // truncated name beside the sign-out control.
  const slot = "flex h-8 w-[104px] items-center justify-end";

  if (!ready) {
    return <div className={slot} aria-hidden="true" />;
  }

  if (!user) {
    return (
      <div className={slot}>
        <span
          title="Sign in — Coming Soon"
          className="flex items-center gap-1.5 cursor-not-allowed text-ld12 text-ld-text2/70"
        >
          <span>Sign in</span>
          <span className="rounded-ldXs bg-ld-elevated px-1.5 py-0.5 text-[9px] font-mono font-semibold uppercase tracking-wider text-ld-accent">
            Soon
          </span>
        </span>
      </div>
    );
  }

  const label = sessionLabel(user);

  return (
    <div className={`${slot} gap-1.5`}>
      <Link
        href="/dashboard"
        title={label}
        className="min-w-0 truncate text-ld12 text-ld-text2 transition-colors hover:text-ld-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ld-accent"
      >
        {label}
      </Link>
      <button
        type="button"
        onClick={signOut}
        disabled={signingOut}
        aria-label={`Sign out of ${label}`}
        title="Sign out"
        className="grid h-7 w-7 shrink-0 place-items-center rounded-ldXs text-ld-muted transition-colors hover:bg-ld-elevated hover:text-ld-text disabled:opacity-50"
      >
        <SignOut size={15} strokeWidth={1.6} aria-hidden />
      </button>
    </div>
  );
}
