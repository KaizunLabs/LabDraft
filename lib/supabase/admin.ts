import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { SUPABASE_SERVICE_ROLE_KEY_VAR, requirePublicSupabaseConfig } from "./env";

/**
 * Service-role Supabase client — the privileged escape hatch.
 *
 * This key **bypasses Row Level Security completely**. It can read, modify
 * and delete every row belonging to every user. Treat any code path that
 * touches it as security-critical.
 *
 * Three deliberate defences:
 *
 *   1. **`import "server-only"` on line 1.** If any client component, or
 *      anything reachable from one, ever imports this module, the build
 *      fails instead of shipping the key to browsers. A runtime check could
 *      not offer that — by the time it ran, the key would already be in the
 *      bundle. This is the single most important line in the file.
 *   2. **No module-level instantiation.** The client is built inside the
 *      function, so merely importing this module never reads the key and an
 *      unconfigured deployment fails at the call site (with a clear message)
 *      rather than at import time, where it would break the whole route.
 *   3. **No session persistence.** Auto-refresh and session storage are off:
 *      there is no user session here to keep, and leaving them on would have
 *      the client try to write cookies for a "user" that is really the
 *      server's own god-mode credential.
 *
 * Legitimate uses are narrow and all of them are things the user must not be
 * able to do to themselves — writing `role`, `daily_generations` and the
 * usage counters, and appending to `audit_logs`. Everything else must go
 * through lib/supabase/server.ts so RLS stays in force.
 */
export function createAdminClient() {
  const { url } = requirePublicSupabaseConfig();
  const serviceRoleKey = process.env[SUPABASE_SERVICE_ROLE_KEY_VAR]?.trim();

  if (!serviceRoleKey) {
    throw new Error(
      `${SUPABASE_SERVICE_ROLE_KEY_VAR} is not set — the privileged Supabase client is ` +
        `unavailable. See .env.example.`
    );
  }

  return createSupabaseClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false
    }
  });
}

/** True when the privileged client can be constructed. Lets callers degrade
 *  gracefully instead of throwing on a deployment that has not configured it. */
export function isAdminClientConfigured(): boolean {
  return Boolean(process.env[SUPABASE_SERVICE_ROLE_KEY_VAR]?.trim());
}
