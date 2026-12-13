import "server-only";

import {
  TIER_QUOTAS,
  generationLimit,
  remainingCodeStudioRuns,
  remainingGenerations,
  type UsageToday,
  type Viewer
} from "@/lib/auth/capabilities";
import { getUsageToday } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { getOptionalUser } from "@/lib/supabase/session";
import { isAdminClientConfigured } from "@/lib/supabase/admin";
import { monthlyGenerationQuery, sumGenerations } from "@/lib/auth/usage-period";
import { readAccountPdfPlan } from "@/lib/paddle-sandbox";
import type { AccountPlan } from "@/lib/pdf-plans";

/**
 * Dashboard data.
 *
 * Everything the dashboard renders is fetched here, on the server, in one
 * pass. Two consequences, both deliberate:
 *
 *   1. **No Supabase client reaches the browser.** The dashboard is built
 *      from Server Components, so the ~68 kB client library that
 *      lib/supabase/client.ts pulls in is never part of this route's bundle.
 *      The dashboard ships almost no JavaScript at all.
 *   2. **No request waterfall.** The summary queries below run concurrently
 *      rather than each component fetching for itself, which would serialise
 *      them and make the page as slow as the sum of its parts.
 *
 * Summary data only (requirement 5). Nothing here selects `generated_result`
 * — a practical's content is fetched only when one is actually opened, via
 * /api/v1/practicals/[id]/current.
 */

/** Cards show a short preview; the full library lives behind its own view. */
const PREVIEW_LIMIT = 5;
const ACTIVITY_LIMIT = 8;

/** Never `generated_result`. See the module note. */
const SUMMARY_COLUMNS =
  "id, lineage_id, lab_type, title, subject, language, is_favorite, version_number, created_at, last_opened_at";

export type PracticalSummary = {
  id: string;
  lineage_id: string;
  lab_type: string;
  title: string;
  subject: string | null;
  language: string | null;
  is_favorite: boolean;
  version_number: number;
  created_at: string;
  last_opened_at: string | null;
};

export type ActivityEntry = {
  id: number;
  event: string;
  created_at: string;
  target_id: string | null;
};

export type DashboardSummary = {
  profile: {
    fullName: string | null;
    email: string | null;
    avatarPath: string | null;
    provider: string | null;
    memberSince: string | null;
  };
  usage: UsageToday;
  usageAvailable: boolean;
  accountPlan: AccountPlan | null;
  generationsThisMonth: number | null;
  quota: {
    generationsAvailable: boolean;
    generationsLimit: number | null;
    generationsRemaining: number | null;
    codeStudioLimit: number | null;
    codeStudioRemaining: number | null;
  };
  counts: {
    saved: number;
    favorites: number;
  };
  recent: PracticalSummary[];
  favorites: PracticalSummary[];
  activity: ActivityEntry[];
  /** True when a query failed; the page degrades instead of erroring. */
  degraded: boolean;
};

/**
 * Every query is individually fault-tolerant.
 *
 * A dashboard is a read-only overview — if the activity feed is unavailable
 * there is no reason to fail the whole page, and an error boundary here would
 * hide the quota and library the user actually came for. Failed sections
 * render empty and `degraded` is set so the UI can say so honestly.
 */
async function safe<T>(promise: PromiseLike<T>, fallback: T): Promise<[T, boolean]> {
  try {
    const result = await promise;
    if (result && typeof result === "object" && "error" in result && result.error) return [fallback, true];
    return [result, false];
  } catch (err) {
    console.error("[LabDraft Dashboard] query failed:", err);
    return [fallback, true];
  }
}

export async function getDashboardSummary(viewer: Viewer): Promise<DashboardSummary> {
  const supabase = await createClient();
  const userId = viewer.userId!;
  let usageFailed = !isAdminClientConfigured();
  const monthlyQuery = monthlyGenerationQuery(supabase, userId);

  // Queries are issued together. The awaits below resolve an already-running set,
  // so total latency is the slowest query rather than the sum.
  const profileQuery = supabase
    .from("profiles")
    .select("full_name, email, avatar_url, provider, created_at")
    .eq("id", userId)
    .maybeSingle();

  const savedCountQuery = supabase
    .from("latest_practicals")
    .select("id", { count: "exact", head: true })
    .is("deleted_at", null);

  const favoritesCountQuery = supabase
    .from("latest_practicals")
    .select("id", { count: "exact", head: true })
    .is("deleted_at", null)
    .eq("is_favorite", true);

  const recentQuery = supabase
    .from("latest_practicals")
    .select(SUMMARY_COLUMNS)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(PREVIEW_LIMIT);

  const favoritesQuery = supabase
    .from("latest_practicals")
    .select(SUMMARY_COLUMNS)
    .is("deleted_at", null)
    .eq("is_favorite", true)
    .order("created_at", { ascending: false })
    .limit(PREVIEW_LIMIT);

  // Readable under the audit_logs_select_own policy — a user can see their
  // own trail and nobody else's.
  const activityQuery = supabase
    .from("audit_logs")
    .select("id, event, created_at, target_id")
    .order("created_at", { ascending: false })
    .limit(ACTIVITY_LIMIT);

  const [
    [profileRes, profileFailed],
    [savedRes, savedFailed],
    [favCountRes, favCountFailed],
    [recentRes, recentFailed],
    [favRes, favFailed],
    [activityRes, activityFailed],
    [monthRes, monthFailed],
    usage,
    authUser,
    accountPlan
  ] = await Promise.all([
    safe(profileQuery, { data: null } as { data: Record<string, unknown> | null }),
    safe(savedCountQuery, { count: 0 } as { count: number | null }),
    safe(favoritesCountQuery, { count: 0 } as { count: number | null }),
    safe(recentQuery, { data: [] } as { data: unknown[] | null }),
    safe(favoritesQuery, { data: [] } as { data: unknown[] | null }),
    safe(activityQuery, { data: [] } as { data: unknown[] | null }),
    safe<{ data: { generations: number }[] | null }>(monthlyQuery, { data: [] }),
    getUsageToday(viewer, () => { usageFailed = true; }),
    getOptionalUser(),
    readAccountPdfPlan(userId)
  ]);

  const profileRow = (profileRes.data ?? {}) as Record<string, unknown>;
  const quotas = TIER_QUOTAS[viewer.tier];

  // Identity fields come from the live auth user first, and fall back to the
  // denormalised profiles row only when the session lookup is unavailable.
  // profiles is a copy written once by the signup trigger and never
  // reconciled; when that row is missing entirely (a user whose signup raced
  // or predated the trigger — the same condition that makes settings saving
  // fail with a foreign-key violation, see lib/dashboard/settings-actions.ts)
  // every field read from it renders blank. auth.users has no such gap. This
  // is the same fix already applied to email in 56b0d8c, extended to the
  // remaining identity fields that were still reading the stale copy.
  const meta = (authUser?.user_metadata ?? {}) as Record<string, unknown>;
  const authFullName =
    (meta.full_name as string) || (meta.name as string) || (meta.user_name as string) || null;
  const authProvider = (authUser?.app_metadata?.provider as string | undefined) ?? null;

  const monthlyCount = sumGenerations(monthRes.data ?? []);
  return {
    profile: {
      fullName: authFullName ?? (profileRow.full_name as string) ?? null,
      email: authUser?.email ?? (profileRow.email as string) ?? null,
      avatarPath: (profileRow.avatar_url as string) ?? null,
      provider: authProvider ?? (profileRow.provider as string) ?? null,
      memberSince: authUser?.created_at ?? (profileRow.created_at as string) ?? null
    },
    usage,
    usageAvailable: !usageFailed,
    accountPlan,
    generationsThisMonth: usageFailed || monthFailed ? null : monthlyCount,
    quota: {
      generationsAvailable: !usageFailed && !monthFailed && (viewer.tier !== "student" || accountPlan !== null),
      generationsLimit: generationLimit(viewer, accountPlan ?? undefined),
      generationsRemaining: remainingGenerations(viewer, monthlyCount, accountPlan ?? undefined),
      codeStudioLimit: quotas.codeStudioRunsPerDay,
      codeStudioRemaining: remainingCodeStudioRuns(viewer, usage)
    },
    counts: {
      saved: savedRes.count ?? 0,
      favorites: favCountRes.count ?? 0
    },
    recent: (recentRes.data ?? []) as unknown as PracticalSummary[],
    favorites: (favRes.data ?? []) as unknown as PracticalSummary[],
    activity: (activityRes.data ?? []) as unknown as ActivityEntry[],
    degraded:
      profileFailed ||
      savedFailed ||
      favCountFailed ||
      recentFailed ||
      favFailed ||
      activityFailed || usageFailed || monthFailed
  };
}
