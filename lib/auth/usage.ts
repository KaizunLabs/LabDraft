import "server-only";

import { getClientIp } from "@/lib/api-security";
import { getQuotaCount, incrementQuota } from "@/lib/rate-limit-store";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { EMPTY_USAGE, type UsageToday, type Viewer } from "./capabilities";
import { DEVICE_COOKIE_NAME, readDeviceId } from "./device-id";
import { monthlyGenerationQuery, sumGenerations } from "./usage-period";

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
export async function readDeviceIdFromRequest(req: Request): Promise<string | null> {
  const header = req.headers.get("cookie");
  if (!header) return null;

  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== DEVICE_COOKIE_NAME) continue;
    return readDeviceId(part.slice(separator + 1).trim());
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
): Promise<UsageToday | null> {
  if (viewer.userId) {
    // Signed-in usage is read from Postgres by lib/auth/viewer.ts, which the
    // caller already has. Returning empty here would silently reset a
    // signed-in user's quota, so this path is not used for them.
    return EMPTY_USAGE;
  }

  const [generations, codeStudioRuns] = await Promise.all([
    getQuotaCount(`${subject.key}:gen`),
    getQuotaCount(`${subject.key}:cs`)
  ]);
  return generations === null || codeStudioRuns === null ? null : { generations, codeStudioRuns };
}

export async function getPracticalGenerationsThisMonth(viewer: Viewer, subject: RateLimitSubject): Promise<number | null> {
  if (!viewer.userId) return getQuotaCount(`${subject.key}:gen`, "month");
  try {
    const { data, error } = await monthlyGenerationQuery(await createClient(), viewer.userId)
      .abortSignal(AbortSignal.timeout(2500));
    return error ? null : sumGenerations(data ?? []);
  } catch {
    return null;
  }
}

export function usageUnavailable() {
  return { ok: false, status: 503, error: "Usage tracking is temporarily unavailable. Please try again shortly.", code: "usage_unavailable" } as const;
}

export async function consumeGenerationUsage(
  viewer: Viewer,
  subject: RateLimitSubject,
  codeStudio: boolean,
  limit: number | null
): Promise<boolean | null> {
  if (!viewer.userId) {
    const result = await incrementQuota(`${subject.key}:${codeStudio ? "cs" : "gen"}`, 1, limit ?? undefined, codeStudio ? "day" : "month");
    return result === null ? null : result > 0;
  }
  try {
    const admin = createAdminClient();
    const args = { p_user_id: viewer.userId, p_limit: limit };
    const rpc = codeStudio
      ? admin.rpc("consume_generation_usage", { ...args, p_code_studio: true })
      : admin.rpc("consume_monthly_practical_generation", args);
    const { data, error } = await rpc.abortSignal(AbortSignal.timeout(2500));
    if (!error && typeof data === "boolean") return data;
    console.error("[LabDraft Usage] generation counter failed:", error?.code ?? "invalid_response");
  } catch {
    console.error("[LabDraft Usage] generation counter failed or timed out");
  }
  return null;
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
      if (!isAdminClientConfigured()) {
        console.error("[LabDraft Usage] unavailable: server usage credential is not configured");
        return;
      }
      const admin = createAdminClient();
      // Routed through the SECURITY DEFINER function from migration 004 so
      // the increment is a single atomic statement. A read-then-write from
      // here would lose increments under the concurrency a 20-practical bulk
      // job creates — which is exactly when accurate counting matters.
      const { error } = await admin.rpc("increment_usage", {
        p_user_id: viewer.userId,
        p_generations: delta.generations ?? 0,
        p_code_studio_runs: delta.codeStudioRuns ?? 0,
        p_exports_pdf: delta.exportsPdf ?? 0,
        p_exports_docx: delta.exportsDocx ?? 0,
        p_saves: delta.saves ?? 0
      }).abortSignal(AbortSignal.timeout(2500));
      if (error) console.error("[LabDraft Usage] increment failed:", error.code ?? "database_error");
      return;
    }

    const writes: Promise<unknown>[] = [];
    if (delta.generations) {
      writes.push(incrementQuota(`${subject.key}:gen`, delta.generations, undefined, "month"));
    }
    if (delta.codeStudioRuns) {
      writes.push(incrementQuota(`${subject.key}:cs`, delta.codeStudioRuns));
    }
    await Promise.all(writes);
  } catch {
    console.error("[LabDraft Usage] increment failed or timed out");
  }
}

/** Cheap synchronous "might this request carry a session?" check — an `sb-`
 *  auth cookie present. Lets the generation hot path skip the auth round-trip
 *  entirely for guests, who are the majority of traffic. */
export function requestHasSupabaseAuthCookie(req: Request): boolean {
  const header = req.headers.get("cookie");
  if (!header) return false;
  return /(?:^|;)\s*sb-[^=]+=/.test(header);
}
