import { createBrowserClient } from "@supabase/ssr";

import { requirePublicSupabaseConfig } from "./env";

/**
 * Browser-side Supabase client.
 *
 * Only ever holds the anon/publishable key, so every query it makes is
 * subject to Row Level Security. Nothing this client can do is trusted by
 * the server: session state read here drives UI affordances only, and every
 * protected action is re-checked server-side against auth.getUser() (see
 * lib/supabase/server.ts). A user editing their own JavaScript can change
 * what this client believes and gain nothing.
 *
 * PKCE is set explicitly. @supabase/ssr already defaults to it, but the flow
 * is a security property rather than a preference: PKCE keeps the code→token
 * exchange bound to a verifier this browser generated, so an authorization
 * code intercepted from the redirect URL cannot be redeemed by anyone else.
 * Pinning it here means a future default change cannot silently downgrade us
 * to the implicit flow, which would put tokens in the URL fragment.
 */
export function createClient() {
  const { url, anonKey } = requirePublicSupabaseConfig();

  return createBrowserClient(url, anonKey, {
    auth: {
      flowType: "pkce",
      autoRefreshToken: true,
      persistSession: true,
      // The session is carried in cookies (written by the middleware in
      // Phase 2) so the server can read it too. Leaving URL detection on
      // would also have this client try to consume the ?code= parameter that
      // /auth/callback is responsible for exchanging.
      detectSessionInUrl: false
    }
  });
}
