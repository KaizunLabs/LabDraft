import "server-only";

import { distributedLimitsRequired, getQuotaCount } from "@/lib/rate-limit-store";
import { isAdminClientConfigured } from "@/lib/supabase/admin";
import { readAccountPdfPlan } from "@/lib/paddle-sandbox";
import { canGenerate, canUseCodeStudio, EMPTY_USAGE, generationLimit, GUEST, TIER_QUOTAS } from "./capabilities";
import { isDeviceTrackingConfigured } from "./device-id";
import { guard, guardResponse, apiError } from "./guard";
import {
  consumeGenerationUsage,
  getPracticalGenerationsThisMonth,
  readDeviceIdFromRequest,
  recordUsage,
  requestHasSupabaseAuthCookie,
  resolveRateLimitSubject,
  usageUnavailable
} from "./usage";

type GenerationUsage = {
  denial: Response | null;
  complete: () => Promise<Response | null>;
};

const unmetered: GenerationUsage = { denial: null, complete: async () => null };

export async function prepareGenerationUsage(req: Request, codeStudio = false): Promise<GenerationUsage> {
  const meterGuests = distributedLimitsRequired || isDeviceTrackingConfigured();
  const capability = codeStudio ? "code_studio" : "generate";
  const auth = requestHasSupabaseAuthCookie(req) ? await guard(req, { capability, withUsage: codeStudio }) : null;
  if (auth && !auth.ok) return { ...unmetered, denial: guardResponse(auth) };

  const viewer = auth?.viewer ?? GUEST;
  if (!viewer.userId && !meterGuests) return unmetered;
  const adminConfigured = isAdminClientConfigured();
  if (viewer.userId && distributedLimitsRequired && !adminConfigured) {
    return { ...unmetered, denial: guardResponse(usageUnavailable()) };
  }

  const subject = auth?.subject ?? resolveRateLimitSubject(req, viewer, await readDeviceIdFromRequest(req));
  const [count, plan] = await Promise.all([
    codeStudio
      ? auth?.usage.codeStudioRuns ?? getQuotaCount(`${subject.key}:cs`)
      : getPracticalGenerationsThisMonth(viewer, subject),
    !codeStudio && viewer.tier === "student" && viewer.userId ? readAccountPdfPlan(viewer.userId) : "free" as const
  ]);
  if (count === null) return { ...unmetered, denial: guardResponse(usageUnavailable()) };
  if (!plan && (distributedLimitsRequired || adminConfigured)) {
    return { ...unmetered, denial: guardResponse(usageUnavailable()) };
  }
  const permissionFor = (used: number) => codeStudio
    ? canUseCodeStudio(viewer, { ...EMPTY_USAGE, codeStudioRuns: used })
    : canGenerate(viewer, used, plan ?? undefined);
  const permission = permissionFor(count);
  if (!permission.allowed) {
    return { ...unmetered, denial: apiError(permission.message, permission.status, permission.reason) };
  }

  const limit = codeStudio ? TIER_QUOTAS[viewer.tier].codeStudioRunsPerDay : generationLimit(viewer, plan ?? undefined);
  let completion: Promise<Response | null> | undefined;
  return {
    denial: null,
    complete: () => completion ??= (async () => {
      if (viewer.userId && !adminConfigured) {
        await recordUsage(viewer, subject, codeStudio ? { codeStudioRuns: 1 } : { generations: 1 });
        return null;
      }
      const consumed = await consumeGenerationUsage(viewer, subject, codeStudio, limit);
      if (consumed === null) return guardResponse(usageUnavailable());
      if (consumed) return null;
      // Another request took the last unit while this result was being prepared.
      const denial = permissionFor(limit ?? 0);
      return denial.allowed ? guardResponse(usageUnavailable()) : apiError(denial.message, denial.status, denial.reason);
    })()
  };
}
