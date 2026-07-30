"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { sessionLabel, useAuthSession } from "@/components/auth/useAuthSession";
import { SignIn, SignOut } from "@/lib/icons";

type Props = {
  /** Collapsed rail: icon only, label supplied as a tooltip. */
  collapsed: boolean;
};

/**
 * The sidebar's session slot — vertical counterpart to AuthNavButton.
 *
 * Both read the SAME hook (useAuthSession), so there is one client-side session
 * implementation in the app; this file is presentation only and contains no
 * cookie, token or sign-out logic of its own.
 *
 * Occupies a fixed height in every state — signed out, signed in, and the
 * pre-resolution placeholder — so the sidebar's lower items do not jump when
 * the session resolves after paint.
 */
export default function SidebarAuthBlock({ collapsed }: Props) {
  const pathname = usePathname();
  const { user, ready, signingOut, signOut } = useAuthSession();

  const row =
    "flex h-9 w-full items-center gap-3 rounded-ldSm px-3 text-ld13 transition-colors";

  if (!ready) {
    // Reserved space, not a spinner: this resolves in a few ms for guests (the
    // cookie probe is synchronous) and a flash of skeleton would be noise.
    return <div className="h-9" aria-hidden="true" />;
  }

  if (!user) {
    const next = pathname && pathname !== "/" ? `?next=${encodeURIComponent(pathname)}` : "";
    return (
      <Link
        href={`/auth/login${next}`}
        title={collapsed ? "Sign in / Sign up" : undefined}
        className={`${row} text-ld-text2 hover:bg-ld-elevated hover:text-ld-text ${
          collapsed ? "justify-center px-0" : ""
        }`}
      >
        <SignIn size={17} strokeWidth={1.6} aria-hidden className="shrink-0" />
        {!collapsed && <span className="truncate">Sign in / Sign up</span>}
      </Link>
    );
  }

  const label = sessionLabel(user);

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={signOut}
        disabled={signingOut}
        title={`${label} — sign out`}
        aria-label={`Sign out of ${label}`}
        className={`${row} justify-center px-0 text-ld-text2 hover:bg-ld-elevated hover:text-ld-text disabled:opacity-60`}
      >
        <SignOut size={17} strokeWidth={1.6} aria-hidden className="shrink-0" />
      </button>
    );
  }

  return (
    <div className="rounded-ldSm border border-ld-border bg-ld-elevated/60 p-2">
      <div className="flex items-center gap-2 px-1 pb-2">
        {/* Monogram, not an avatar image: no upload exists yet and a remote
            image here would be a layout-shift source on every page. */}
        <span
          aria-hidden="true"
          className="grid h-6 w-6 shrink-0 place-items-center rounded-ldPill bg-ld-accent font-mono text-ld10 text-ld-onAccent"
        >
          {label.slice(0, 1).toUpperCase()}
        </span>
        <span className="min-w-0 truncate text-ld12 text-ld-text" title={label}>
          {label}
        </span>
      </div>
      <button
        type="button"
        onClick={signOut}
        disabled={signingOut}
        className="flex h-8 w-full items-center gap-2 rounded-ldXs px-2 text-ld12 text-ld-text2 transition-colors hover:bg-ld-surface hover:text-ld-text disabled:opacity-60"
      >
        <SignOut size={15} strokeWidth={1.6} aria-hidden className="shrink-0" />
        {signingOut ? "Signing out…" : "Sign out"}
      </button>
    </div>
  );
}
