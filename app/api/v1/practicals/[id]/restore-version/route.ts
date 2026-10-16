import { readJsonBody } from "@/lib/api-security";
import { auditContextFromRequest, recordAuditEventAsync } from "@/lib/auth/audit";
import { apiError, apiSuccess, guard, guardResponse } from "@/lib/auth/guard";
import { restoreVersion } from "@/lib/practicals/repository";
import { isUuid } from "@/lib/practicals/validation";
import { createClient } from "@/lib/supabase/server";

/**
 * /api/v1/practicals/[id]/restore-version — POST
 *
 * Reverts to an older revision. `[id]` is the revision to restore FROM.
 *
 * Creates a NEW revision carrying that content (requirement 3). It does not
 * move a pointer, delete the revisions in between, or rewrite the target — the
 * revert is itself an event in the history, so a user who reverts and then
 * changes their mind can revert the revert.
 *
 *   v1  v2  v3       restore v1  ->   v1  v2  v3  v4 (= v1's content)
 *
 * Not to be confused with /restore, which undoes a soft DELETE of the whole
 * practical.
 *
 * Optional body: `{ "summary": "why" }`. Absent, the SQL function labels the
 * new revision "Restored from version N".
 */

export const dynamic = "force-dynamic";

const MAX_SUMMARY = 300;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await guard(req, { capability: "save_practical" });
  if (!auth.ok) return guardResponse(auth);
  if (!isUuid((await params).id)) return apiError("Revision not found.", 404, "not_found");

  // Body is optional — a bare POST is a valid restore.
  let summary: string | null = null;
  if (req.headers.get("content-length") && req.headers.get("content-length") !== "0") {
    const body = await readJsonBody(req);
    if (body.ok && body.data && typeof body.data === "object") {
      const raw = (body.data as Record<string, unknown>).summary;
      if (typeof raw === "string") {
        const trimmed = raw.trim().slice(0, MAX_SUMMARY);
        summary = trimmed || null;
      }
    }
  }

  try {
    const supabase = await createClient();
    const created = await restoreVersion(supabase, (await params).id, summary);
    if (!created) return apiError("Revision not found.", 404, "not_found");

    recordAuditEventAsync("revision_restored", {
      ...auditContextFromRequest(req),
      userId: auth.viewer.userId,
      targetId: String(created.id),
      metadata: {
        restored_from: (await params).id,
        new_version: Number(created.version_number)
      }
    });

    return apiSuccess(created, undefined, 201);
  } catch (err) {
    if (err && typeof err === "object" && "message" in err) {
      if (String((err as { message: unknown }).message).includes("revision not found")) {
        return apiError("Revision not found.", 404, "not_found");
      }
    }
    console.error("[LabDraft API] revision restore failed:", err);
    return apiError("Could not restore that revision.", 500, "restore_version_failed");
  }
}
