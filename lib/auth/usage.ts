import "server-only";

import { getClientIp } from "@/lib/api-security";
import { getDailyQuotaCount, incrementDailyQuota } from "@/lib/rate-limit-store";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { getOptionalUser } from "@/lib/supabase/session";
import { EMPTY_USAGE, type UsageToday, type Viewer } from "./capabilities";
import { DEVICE_COOKIE_NAME, readDeviceId } from "./device-id";

/**
 * Quota accounting and the rate-limit subject chain (requirement 6).
 *
 * ## The subject chain
 *
 * Limits are keyed by the most specific identifier available:
 *
 *   1. `user:<uuid>`   — a verified session. Exact, and survives cookie
 *                        clearing, new devices and network changes.
 *   2. `device:<id>`   — a signed, httpOnly cookie (lib/auth/device-id.ts).
 *                        Distinguishes browsers behind one shared IP.
 *   3. `ip:<address>`  — last resort.
 *
 * Falling back to IP *alone* was the original design and it is the reason
 * this chain exists: Indian campus and mobile networks are heavily
 * CGNAT'd, so one public address can front an entire college. A per-IP daily
 * quota would lock out hundreds of students who share an address while a
 * single VPN user walks around it. The device tier fixes the false positives;
 * the IP tier remains as the floor for a client that refuses cookies.
 *
 * None of these is an identity claim. The device cookie is signed only so a
 * client cannot *choose* its own subject — see the extended note in
 * device-id.ts about what this does and does not defend against.
 *
 * ## Two stores, on purpose
 *
 * Signed-in usage lives in Postgres (`usage_counters`), so it is durable,
 * visible to the user, and shared across their devices. Guest usage lives in
 * the KV/in-memory store, because a guest has no row to write to. The tier
 * decides which one is consulted, and neither can be written by a client.
 */

export type RateLimitSubject = {
  key: string;
  kind: "user" | "device" | "ip";
};

/**
 * Resolves the subject for quota accounting.
 *
 * `deviceId` is the already-verified value from the request cookie — callers
 * read and validate it via {@link readDeviceIdFromRequest} so that an invalid
 * signature degrades to the IP tier rather than being honoured.
 */
export function resolveRateLimitSubject(
  req: Request,
  viewer: Viewer,
  deviceId: string | null
): RateLimitSubject {
  if (viewer.userId) {
    return { key: `user:${viewer.userId}`, kind: "user" };
  }
  if (deviceId) {
    return { key: `device:${deviceId}`, kind: "device" };
  }
  return { key: `ip:${getClientIp(req)}`, kind: "ip" };
}

/** Reads and signature-verifies the device cookie from a raw Request. */
export function readDeviceIdFromRequest(req: Request): string | null {
  const header = req.headers.get("cookie");
  if (!header) return null;

  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== DEVICE_COOKIE_NAME) continue;
    return readDeviceId(decodeURIComponent(part.slice(separator + 1).trim()));
  }
  return null;
}

/**
 * Today's usage for quota purposes.
 *
 * Guests are counted per subject in the shared store; signed-in users are
 * counted in Postgres. Only `generations` and `codeStudioRuns` are tracked
 * for guests — exports and saves are not quota-bearing for them (saves are
 * not available at all, and export is unrestricted).
 */
export async function getUsageForSubject(
  viewer: Viewer,
  subject: RateLimitSubject
): Promise<UsageToday> {
  if (viewer.userId) {
    // Signed-in usage is read from Postgres by lib/auth/viewer.ts, which the
    // caller already has. Returning empty here would silently reset a
    // signed-in user's quota, so this path is not used for them.
    return EMPTY_USAGE;
  }

  try {
    const [generations, codeStudioRuns] = await Promise.all([
      getDailyQuotaCount(`${subject.key}:gen`),
      getDailyQuotaCount(`${subject.key}:cs`)
    ]);
    return { generations, codeStudioRuns };
  } catch {
    // Fail open: an unreachable counter store must not block generation. The
    // global daily AI budget in lib/rate-limit-store.ts still caps total spend.
    return EMPTY_USAGE;
  }
}

export type UsageDelta = {
  generations?: number;
  codeStudioRuns?: number;
  exportsPdf?: number;
  exportsDocx?: number;
  saves?: number;
};

/**
 * Records consumed quota **after** the work succeeded.
 *
 * Best-effort and never throws: a failure here costs accounting accuracy, not
 * the user's result. Called after a generation completes, so a request that
 * was rejected, timed out, or that the AI layer never served does not consume
 * the user's daily allowance.
 */
export async function recordUsage(
  viewer: Viewer,
  subject: RateLimitSubject,
  delta: UsageDelta
): Promise<void> {
  try {
    if (viewer.userId) {
      if (!isAdminClientConfigured()) return;
      const admin = createAdminClient();
      // Routed through the SECURITY DEFINER function from migration 004 so
      // the increment is a single atomic statement. A read-then-write from
      // here would lose increments under the concurrency a 20-practical bulk
      // job creates — which is exactly when accurate counting matters.
      await admin.rpc("increment_usage", {
        p_user_id: viewer.userId,
        p_generations: delta.generations ?? 0,
        p_code_studio_runs: delta.codeStudioRuns ?? 0,
        p_exports_pdf: delta.exportsPdf ?? 0,
        p_exports_docx: delta.exportsDocx ?? 0,
        p_saves: delta.saves ?? 0
      });
      return;
    }

    const writes: Promise<unknown>[] = [];
    if (delta.generations) {
      writes.push(incrementDailyQuota(`${subject.key}:gen`, delta.generations));
    }
    if (delta.codeStudioRuns) {
      writes.push(incrementDailyQuota(`${subject.key}:cs`, delta.codeStudioRuns));
    }
    await Promise.all(writes);
  } catch (err) {
    console.error("[LabDraft Usage] Failed to record usage:", err);
  }
}

/** Cheap synchronous "might this request carry a session?" check — an `sb-`
 *  auth cookie present. Lets the generation hot path skip the auth round-trip
 *  entirely for guests, who are the majority of traffic. */
function requestHasSupabaseAuthCookie(req: Request): boolean {
  const header = req.headers.get("cookie");
  if (!header) return false;
  return /(?:^|;)\s*sb-[^=]+=/.test(header);
}

/**
 * Records usage for the signed-in user behind a request, if there is one.
 *
 * Exists so the generation routes can count a signed-in user's activity into
 * the Postgres `usage_counters` the dashboard reads — historically nothing
 * wrote generations there (only saves did, from /api/v1/practicals), so the
 * dashboard showed 0 for every signed-in user no matter how much they
 * generated.
 *
 * Guests are short-circuited before any auth work, so the guest-heavy hot
 * path pays nothing. Best-effort and never throws: a counting miss must never
 * fail a generation. Fire-and-forget by the caller (`void`), matching the
 * existing save-usage call in /api/v1/practicals — recording is best-effort,
 * not part of the response contract.
 *
 * `recordUsage`'s signed-in branch reads only `viewer.userId`, so a minimal
 * viewer built from the session is sufficient and avoids getViewer()'s extra
 * profiles lookup on the hot path.
 */
export async function recordSignedInUsage(req: Request, delta: UsageDelta): Promise<void> {
  try {
    if (!requestHasSupabaseAuthCookie(req)) return;
    if (!isAdminClientConfigured()) return;
    const user = await getOptionalUser();
    if (!user) return;
    const viewer: Viewer = { userId: user.id, tier: "student", emailVerified: false };
    await recordUsage(viewer, { key: `user:${user.id}`, kind: "user" }, delta);
  } catch (err) {
    console.error("[LabDraft Usage] recordSignedInUsage failed:", err);
  }
}
