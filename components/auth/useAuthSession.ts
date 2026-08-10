"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
// Type-only import: erased at compile time, so it pulls no runtime code into
// the bundle. The client itself is imported dynamically below.
import type { User } from "@supabase/supabase-js";

/**
 * The single client-side session implementation.
 *
 * Extracted verbatim from AuthNavButton when the app shell landed, because the
 * shell's sidebar also needs to know who is signed in. Two copies of this
 * would be two chances to get the cookie probe or the unsubscribe wrong, so
 * both consumers call this instead. Behaviour is unchanged from the original.
 *
 * What this returns carries **no authority**. It is a convenience display of
 * what the browser believes; a user who edits their own JavaScript can make it
 * say anything and gain nothing, because every protected action is
 * re-validated server-side with auth.getUser() (see lib/auth/guard.ts).
 *
 * NOTE on lib/auth/viewer.ts: that is the server-side counterpart, and it is
 * deliberately NOT used here. getViewer() reads cookies, so calling it from the
 * root layout would opt every route into dynamic rendering and lose static
 * generation for /, /privacy, /terms, /changelog and the rest. The shell is
 * chrome, not an authorization boundary, so it resolves the session on the
 * client and lets the server keep rendering pages statically.
 */
export type AuthSession = {
  user: User | null;
  /** False until the session is known — render a placeholder, not "Sign in". */
  ready: boolean;
  signingOut: boolean;
  signOut: () => Promise<void>;
};

export function useAuthSession(): AuthSession {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    // Guests must not pay for auth. The shell renders on every page, so a
    // static import of the Supabase client would put ~68 kB of JS into the
    // first-load bundle of every route — including /privacy and /terms, which
    // have nothing to do with accounts. Measured on the original navbar:
    // /privacy went 107 kB -> 175 kB before this was made dynamic.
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
      document.cookie.split(";").some((c) => c.trim().startsWith("sb-"));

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

  async function signOut() {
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

  return { user, ready, signingOut, signOut };
}

/** Display name for a signed-in user, with a stable fallback chain. */
export function sessionLabel(user: User): string {
  return user.user_metadata?.full_name || user.email || "Account";
}
