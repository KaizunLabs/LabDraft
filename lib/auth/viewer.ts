import "server-only";

import { createClient } from "@/lib/supabase/server";
import { getOptionalUser, isEmailVerified } from "@/lib/supabase/session";
import {
  EMPTY_USAGE,
  GUEST,
  TIERS,
  type Tier,
  type UsageToday,
  type Viewer
} from "./capabilities";

/**
 * Builds the {@link Viewer} that every capability check is evaluated against.
 *
 * This is the trust boundary. Everything here is derived from a
 * server-validated session (`auth.getUser()`) and from the database — never
 * from a header, a cookie the client can write, or anything in the request
 * body. If a value could be influenced by the caller, it does not belong in a
 * Viewer.
 *
 * ## Failure posture: degrade DOWN, never up
 *
 * Every fallback in this file resolves to the *least* privileged plausible
 * answer:
 *
 *   - no session, or session validation fails  → guest
 *   - signed in but the profile row is missing → student
 *   - signed in but the profile read errors    → student
 *   - usage counters unreadable                → treated as zero
 *
 * "Student" is the correct degraded answer for a signed-in user because it is
 * the tier every account has by default; falling back to premium or admin on
 * an error would turn a transient database problem into a privilege
 * escalation.
 *
 * The one place this is deliberately generous is usage: if the counters
 * cannot be read, the user is not blocked. That is a considered trade —
 * failing open on quota during an outage costs some AI spend, which the
 * global daily budget in lib/rate-limit-store.ts still caps; failing closed
 * would lock every user out of the product's core feature over a
 * bookkeeping table.
 */

/** Narrows an arbitrary database value to a known tier, defaulting to student. */
function parseTier(value: unknown): Tier {
  if (typeof value !== "string") return "student";
  // 'guest' is never stored — a guest is definitionally a user with no
  // profile row — so a literal 'guest' in the column is data corruption and
  // is treated as the default tier rather than honoured.
  if (value === "guest") return "student";
  return (TIERS as readonly string[]).includes(value) ? (value as Tier) : "student";
}

/**
 * Resolves the current viewer's identity and tier.
 *
 * Does NOT read usage counters — most callers only need to know who is asking
 * and what tier they hold, and a quota lookup on every page render would be a
 * database round trip for nothing. Use {@link getViewerWithUsage} where a
 * quota decision is actually being made.
 */
export async function getViewer(): Promise<Viewer> {
  const user = await getOptionalUser();
  if (!user) return GUEST;

  const baseline: Viewer = {
    tier: "student",
    userId: user.id,
    emailVerified: isEmailVerified(user)
  };

  try {
    const supabase = await createClient();
    // Reads through the anon-key client, so RLS applies and this can only
    // ever return the caller's own row.
    const { data, error } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (error || !data) return baseline;
    return { ...baseline, tier: parseTier(data.role) };
  } catch {
    // Table missing (migrations not applied), network failure, RLS refusal.
    // A signed-in user still gets their signed-in tier.
    return baseline;
  }
}

/** Today's usage for a signed-in viewer. Guests are tracked separately — see
 *  the rate-limit subject in lib/api-security.ts — so they always read zero
 *  here and their quota is enforced against that store instead. */
export async function getUsageToday(viewer: Viewer, onError?: () => void): Promise<UsageToday> {
  if (!viewer.userId) return EMPTY_USAGE;

  try {
    const supabase = await createClient();
    const today = new Date().toISOString().slice(0, 10);

    const { data, error } = await supabase
      .from("usage_counters")
      .select("generations, code_studio_runs")
      .eq("user_id", viewer.userId)
      .eq("usage_date", today)
      .maybeSingle();

    if (error) {
      onError?.();
      return EMPTY_USAGE;
    }
    if (!data) return EMPTY_USAGE;

    return {
      generations: Number(data.generations) || 0,
      codeStudioRuns: Number(data.code_studio_runs) || 0
    };
  } catch {
    onError?.();
    // Fail open — see the module note above.
    return EMPTY_USAGE;
  }
}

/** Convenience for the routes that need both, in one place. */
export async function getViewerWithUsage(): Promise<{ viewer: Viewer; usage: UsageToday }> {
  const viewer = await getViewer();
  const usage = await getUsageToday(viewer);
  return { viewer, usage };
}
