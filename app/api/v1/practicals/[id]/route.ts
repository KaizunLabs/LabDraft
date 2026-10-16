import { readJsonBody } from "@/lib/api-security";
import { auditContextFromRequest, recordAuditEventAsync } from "@/lib/auth/audit";
import { apiError, apiSuccess, guard, guardResponse } from "@/lib/auth/guard";
import {
  getPractical,
  resolveLineage,
  softDelete,
  touchLastOpened,
  updatePractical
} from "@/lib/practicals/repository";
import { isUuid, validateUpdateInput } from "@/lib/practicals/validation";
import { createClient } from "@/lib/supabase/server";

/**
 * /api/v1/practicals/[id]
 *
 *   GET     one practical, including generated_result
 *   PATCH   edit — appends a NEW version, never overwrites
 *   DELETE  soft delete (recoverable via /restore)
 *
 * `id` may be any version in a lineage; every operation resolves it to the
 * lineage first, so a client holding a stale version id still acts on the
 * right practical.
 *
 * A missing row and a row belonging to someone else are indistinguishable
 * here: RLS makes another user's practical invisible, so both produce the
 * same 404. That is intentional — a 403 would confirm the id exists.
 */

export const dynamic = "force-dynamic";

const NOT_FOUND = () => apiError("Practical not found.", 404, "not_found");

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await guard(req, { capability: "view_history", requireAuth: true });
  if (!auth.ok) return guardResponse(auth);
  if (!isUuid((await params).id)) return NOT_FOUND();

  try {
    const supabase = await createClient();
    const practical = await getPractical(supabase, (await params).id);
    if (!practical) return NOT_FOUND();

    // Powers the "continue where you left off" sort. Fire-and-forget: a
    // failed timestamp write must not fail the read.
    void touchLastOpened(
      supabase,
      (practical.parent_practical_id as string | null) ?? (practical.id as string)
    );

    return apiSuccess(practical);
  } catch (err) {
    console.error("[LabDraft API] practical fetch failed:", err);
    return apiError("Could not load that practical.", 500, "fetch_failed");
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await guard(req, { capability: "save_practical" });
  if (!auth.ok) return guardResponse(auth);
  if (!isUuid((await params).id)) return NOT_FOUND();

  const body = await readJsonBody(req);
  if (!body.ok) return apiError(body.error, body.status, "invalid_body");

  const validated = validateUpdateInput(body.data);
  if (!validated.ok) return apiError(validated.error, validated.status, "invalid_input");

  try {
    const supabase = await createClient();
    // Appends a version through create_practical_version — one atomic
    // statement that locks the lineage, computes the next version number and
    // inserts. The previous version is left untouched (requirement 5).
    const created = await updatePractical(supabase, (await params).id, validated.data);
    if (!created) return NOT_FOUND();

    recordAuditEventAsync("practical_saved", {
      ...auditContextFromRequest(req),
      userId: auth.viewer.userId,
      targetId: String(created.id),
      metadata: { action: "update", version: Number(created.version_number) }
    });

    return apiSuccess(created);
  } catch (err) {
    // The function raises no_data_found when the lineage is not visible,
    // which for the caller is the same situation as "does not exist".
    if (err && typeof err === "object" && "message" in err) {
      const message = String((err as { message: unknown }).message);
      if (message.includes("practical not found")) return NOT_FOUND();
    }
    console.error("[LabDraft API] practical update failed:", err);
    return apiError("Could not update that practical.", 500, "update_failed");
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await guard(req, { capability: "save_practical" });
  if (!auth.ok) return guardResponse(auth);
  if (!isUuid((await params).id)) return NOT_FOUND();

  try {
    const supabase = await createClient();
    const lineage = await resolveLineage(supabase, (await params).id);
    if (!lineage) return NOT_FOUND();

    // Soft delete only. Migration 009 withdrew the owner's DELETE policy, so
    // a hard delete is not reachable from a user action at all — the row is
    // recoverable until a service-role purge removes it.
    await softDelete(supabase, lineage);

    recordAuditEventAsync("practical_deleted", {
      ...auditContextFromRequest(req),
      userId: auth.viewer.userId,
      targetId: lineage,
      metadata: { soft: true }
    });

    return apiSuccess({ id: lineage, deleted: true });
  } catch (err) {
    console.error("[LabDraft API] practical delete failed:", err);
    return apiError("Could not delete that practical.", 500, "delete_failed");
  }
}
