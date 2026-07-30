"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
// Type-only import: erased at compile time, so it pulls no runtime code into
// the bundle. The client itself is imported dynamically below.
import type { User } from "@supabase/supabase-js";

/**
 * Navbar authentication entry point — the only change this phase makes to an
 * existing page.
 *
 * Self-contained on purpose. The alternative, a global AuthProvider in
 * app/layout.tsx, would wrap the entire application in a client boundary and
 * touch a file every page depends on. This component subscribes to auth state
 * on its own, so nothing outside the navbar changes.
 *
 * What it renders carries **no authority**. It is a convenience display of
 * what the browser believes; a user who edits their own JavaScript can make
 * it show anything and gain nothing, because every protected action is
 * re-validated server-side with auth.getUser().
 *
 * Renders nothing at all until the session is known, rather than flashing
 * "Sign in" at an already-signed-in user on every navigation.
 */
export default function AuthNavButton() {
  const router = useRouter();
  const pathname = usePathname();

  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    // Guests must not pay for auth. The navbar renders on every page, so a
    // static import of the Supabase client would put ~68 kB of JS into the
    // first-load bundle of every route — including /privacy and /terms, which
    // have nothing to do with accounts. Measured: /privacy went 107 kB ->
    // 175 kB before this was made dynamic.
    //
    // Two things keep that cost off guests entirely:
    //
    //   1. The cookie probe below. @supabase/ssr's auth cookie is readable by
    //      JavaScript (the browser client needs it), so its absence is a
    //      reliable "definitely signed out" signal. A visitor with no session
    //      never imports the client at all.
    //   2. The dynamic import, so even for signed-in users the client loads
    //      after paint rather than blocking it.
    //
    // The probe is only ever used to skip work. It is not an authorization
    // decision — a forged `sb-` cookie buys nothing, because the very next
    // step calls getUser(), which verifies the token against the auth server.
    const looksSignedIn =
      typeof document !== "undefined" &&
      document.cookie.split("; ").some((c) => c.startsWith("sb-"));

    if (!looksSignedIn) {
      setReady(true);
      return;
    }

    void (async () => {
      let supabase;
      try {
        const { createClient } = await import("@/lib/supabase/client");
        supabase = createClient();
      } catch {
        // Unconfigured deployment — show the signed-out state rather than a
        // control that cannot work.
        if (active) setReady(true);
        return;
      }

      const { data } = await supabase.auth.getUser();
      if (!active) return;
      setUser(data.user ?? null);
      setReady(true);

      // Keeps this tab in step with sign-out in another tab, and with token
      // refresh. Only subscribed for users who actually have a session.
      const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
        if (!active) return;
        setUser(session?.user ?? null);
      });
      unsubscribe = () => sub.subscription.unsubscribe();
    })();

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      // Posts to the server route rather than calling supabase.auth.signOut()
      // directly: the route revokes every refresh token for the account
      // (scope: global), which a client-side sign-out does not do. See
      // app/auth/signout/route.ts.
      await fetch("/auth/signout", { method: "POST" });
    } finally {
      setSigningOut(false);
      // Re-runs Server Components so anything session-dependent re-reads.
      router.refresh();
    }
  }

  if (!ready) {
    // Fixed-width placeholder so the navbar does not shift when this
    // resolves.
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

  const label = user.user_metadata?.full_name || user.email || "Account";

  return (
    <span className="flex items-center gap-3">
      <span className="max-w-[12ch] truncate text-sm text-ld-text2" title={label}>
        {label}
      </span>
      <button
        type="button"
        onClick={handleSignOut}
        disabled={signingOut}
        className="nav-link-underline py-2 disabled:opacity-60 md:py-0"
      >
        {signingOut ? "Signing out…" : "Sign out"}
      </button>
    </span>
  );
}
