import { auditContextFromRequest, recordAuditEventAsync } from "@/lib/auth/audit";
import { apiError, apiSuccess, guard, guardResponse } from "@/lib/auth/guard";
import { resolveLineage, restore } from "@/lib/practicals/repository";
import { isUuid } from "@/lib/practicals/validation";
import { createClient } from "@/lib/supabase/server";

/**
 * /api/v1/practicals/[id]/restore — POST
 *
 * Undoes a soft delete by clearing `deleted_at` across the lineage.
 *
 * Reachable because the row was never actually removed: user-initiated
 * deletion has been soft since migration 009. Listing the trash is
 * `GET /api/v1/practicals?deleted=true`.
 *
 * POST rather than PUT — this is an action, not a representation being
 * replaced, and it is not idempotent in the sense that matters here (it emits
 * an audit entry each time).
 */

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await guard(req, { capability: "save_practical" });
  if (!auth.ok) return guardResponse(auth);
  if (!isUuid((await params).id)) return apiError("Practical not found.", 404, "not_found");

  try {
    const supabase = await createClient();
    const lineage = await resolveLineage(supabase, (await params).id);
    if (!lineage) return apiError("Practical not found.", 404, "not_found");

    await restore(supabase, lineage);

    recordAuditEventAsync("practical_restored", {
      ...auditContextFromRequest(req),
      userId: auth.viewer.userId,
      targetId: lineage
    });

    return apiSuccess({ id: lineage, restored: true });
  } catch (err) {
    console.error("[LabDraft API] practical restore failed:", err);
    return apiError("Could not restore that practical.", 500, "restore_failed");
  }
}
