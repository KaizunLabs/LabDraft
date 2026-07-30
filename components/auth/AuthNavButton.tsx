"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { sessionLabel, useAuthSession } from "@/components/auth/useAuthSession";

/**
 * Inline authentication control for a horizontal nav.
 *
 * The session logic it used to own now lives in useAuthSession(), because the
 * app shell's sidebar needs the same thing and two implementations would be two
 * chances to get the cookie probe or the unsubscribe wrong. This component is
 * now purely the horizontal presentation of that state; the sidebar's vertical
 * presentation is components/shell/SidebarAuthBlock.tsx.
 *
 * What it renders carries **no authority** — see useAuthSession().
 *
 * Renders a fixed-width placeholder until the session is known, rather than
 * flashing "Sign in" at an already-signed-in user on every navigation.
 */
export default function AuthNavButton() {
  const pathname = usePathname();
  const { user, ready, signingOut, signOut } = useAuthSession();

  if (!ready) {
    // Fixed-width placeholder so the navbar does not shift when this resolves.
    return <span className="hidden w-20 md:inline-block" aria-hidden="true" />;
  }

  if (!user) {
    // Preserves where the user was, so signing in returns them there. The
    // value is validated again server-side before it is ever redirected to.
    const next = pathname && pathname !== "/" ? `?next=${encodeURIComponent(pathname)}` : "";
    return (
      <Link href={`/auth/login${next}`} className="nav-link-underline py-2 md:py-0">
        Sign in
      </Link>
    );
  }

  const label = sessionLabel(user);

  return (
    <span className="flex items-center gap-3">
      <span className="max-w-[12ch] truncate text-sm text-ld-text2" title={label}>
        {label}
      </span>
      <button
        type="button"
        onClick={signOut}
        disabled={signingOut}
        className="nav-link-underline py-2 disabled:opacity-60 md:py-0"
      >
        {signingOut ? "Signing out…" : "Sign out"}
      </button>
    </span>
  );
}
