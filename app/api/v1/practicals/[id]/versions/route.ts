import { apiError, apiSuccess, guard, guardResponse } from "@/lib/auth/guard";
import { getVersions, resolveLineage } from "@/lib/practicals/repository";
import { isUuid } from "@/lib/practicals/validation";
import { createClient } from "@/lib/supabase/server";

/**
 * /api/v1/practicals/[id]/versions — GET
 *
 * Revision history for a lineage, newest first.
 *
 * Returns metadata only — id, version number, timestamps, editor, title. The
 * content of each revision is fetched individually via
 * GET /api/v1/practicals/[versionId], which is the same reasoning behind the
 * list endpoint's column list: `generated_result` is capped at 1 MB per row,
 * so returning every revision's payload would move tens of megabytes to
 * render a list of version numbers (requirement 6).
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

    const versions = await getVersions(supabase, lineage);
    return apiSuccess({ lineageId: lineage, versions });
  } catch (err) {
    console.error("[LabDraft API] version history failed:", err);
    return apiError("Could not load version history.", 500, "versions_failed");
  }
}
