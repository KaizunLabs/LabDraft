import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

import { requirePublicSupabaseConfig } from "./env";

/**
 * Server-side Supabase client for Server Components, Route Handlers and
 * Server Actions.
 *
 * Uses the anon key, not the service-role key: this client acts *as the
 * signed-in user*, so Row Level Security still applies to everything it
 * reads and writes. That is the property that makes RLS the real access
 * boundary rather than a decoration — a bug in a route handler cannot read
 * another user's rows, because the database refuses.
 *
 * A fresh client is created per request. It must never be hoisted to a
 * module-level singleton: the cookie store it closes over belongs to one
 * request, and sharing it across concurrent requests on a warm serverless
 * instance would leak one user's session into another's response.
 *
 * IMPORTANT for callers: read the user with `supabase.auth.getUser()`, never
 * `getSession()`. getSession() returns whatever the cookie claims, without
 * verification — a forged cookie satisfies it. getUser() revalidates the JWT
 * against the auth server, which is what "validate sessions server-side"
 * actually requires. A typed `requireUser()` wrapper lands in Phase 2.
 */
export async function createClient() {
  const { url, anonKey } = requirePublicSupabaseConfig();
  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    auth: {
      // Pinned for the same reason as the browser client — see
      // lib/supabase/client.ts. The server half of the PKCE exchange reads
      // the verifier cookie the browser client wrote.
      flowType: "pkce"
    },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components are not allowed to write cookies, and Next
          // throws if you try. That is expected and harmless here: token
          // refresh is the middleware's job (Phase 2), and it writes the
          // refreshed cookies onto a real response. Swallowing this keeps
          // read-only session checks working inside Server Components
          // instead of crashing the render.
        }
      }
    }
  });
}
