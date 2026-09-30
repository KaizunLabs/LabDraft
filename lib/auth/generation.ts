import "server-only";

import { canGenerate, canUseCodeStudio } from "./capabilities";
import { guard, guardResponse, apiError } from "./guard";
import { recordUsage, requestHasSupabaseAuthCookie } from "./usage";

/** Guests retain the existing IP/spend limits; account quotas use durable usage rows. */
export async function prepareGenerationUsage(req: Request, codeStudio = false) {
  if (!requestHasSupabaseAuthCookie(req)) {
    return { denial: null, complete: async () => {} };
  }
  const auth = await guard(req, { capability: codeStudio ? "code_studio" : "generate", withUsage: true });
  if (!auth.ok) return { denial: guardResponse(auth), complete: async () => {} };
  if (!auth.viewer.userId) return { denial: null, complete: async () => {} };
  const permission = codeStudio ? canUseCodeStudio(auth.viewer, auth.usage) : canGenerate(auth.viewer, auth.usage);
  if (!permission.allowed) {
    return { denial: apiError(permission.message, permission.status, permission.reason), complete: async () => {} };
  }
  let completion: Promise<void> | undefined;
  return {
    denial: null,
    complete: () => completion ??= recordUsage(auth.viewer, auth.subject, codeStudio ? { codeStudioRuns: 1 } : { generations: 1 })
  };
}
