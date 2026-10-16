import { apiError, apiSuccess, guard, guardResponse } from "@/lib/auth/guard";
import { getCurrentVersion, resolveLineage, touchLastOpened } from "@/lib/practicals/repository";
import { isUuid } from "@/lib/practicals/validation";
import { createClient } from "@/lib/supabase/server";

/**
 * /api/v1/practicals/[id]/current — GET
 *
 * The newest revision of a lineage, with full content.
 *
 * Distinct from `GET /practicals/[id]`, which returns the *specific* revision
 * asked for. This one answers "whatever is current now", so a client holding
 * any version id — including a stale one from a cached list — can open the
 * practical without first fetching the revision tree to work out which id is
 * newest (requirement 2).
 *
 * That separation is what lets the dashboard stay cheap: it lists summaries,
 * and only this endpoint ever transfers `generated_result`.
 */

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await guard(req, { capability: "view_history", requireAuth: true });
  if (!auth.ok) return guardResponse(auth);
  if (!isUuid((await params).id)) return apiError("Practical not found.", 404, "not_found");

  try {
    const supabase = await createClient();
    const lineage = await resolveLineage(supabase, (await params).id);
    if (!lineage) return apiError("Practical not found.", 404, "not_found");

    const current = await getCurrentVersion(supabase, lineage);
    if (!current) return apiError("Practical not found.", 404, "not_found");

    void touchLastOpened(supabase, lineage);
    return apiSuccess(current);
  } catch (err) {
    console.error("[LabDraft API] current revision fetch failed:", err);
    return apiError("Could not load that practical.", 500, "fetch_failed");
  }
}
