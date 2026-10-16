import { readJsonBody } from "@/lib/api-security";
import { auditContextFromRequest, recordAuditEventAsync } from "@/lib/auth/audit";
import { apiError, apiSuccess, guard, guardResponse } from "@/lib/auth/guard";
import { recordUsage } from "@/lib/auth/usage";
import { listPracticals, savePractical } from "@/lib/practicals/repository";
import { parseListQuery, validateSaveInput } from "@/lib/practicals/validation";
import { createClient } from "@/lib/supabase/server";

/**
 * /api/v1/practicals — the saved-practical collection.
 *
 *   GET   list (pagination, search, filters, sort)
 *   POST  save a new practical
 *
 * Versioned path because the response shape here is a contract the dashboard
 * and any future client depend on; the pre-existing unversioned routes
 * (/api/generate and friends) are left exactly where they are.
 *
 * Authorization is `guard()` and nothing else — no role comparison, no tier
 * check, no ownership predicate. Ownership is enforced by RLS one layer down,
 * so even a bug in this file cannot return another user's rows.
 */

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  // view_history rather than save_practical: reading the library is a
  // different permission from writing to it, and conflating them would gate
  // the dashboard behind email verification for no reason.
  const auth = await guard(req, { capability: "view_history", requireAuth: true });
  if (!auth.ok) return guardResponse(auth);

  const query = parseListQuery(new URL(req.url).searchParams);

  try {
    const supabase = await createClient();
    const { items, total } = await listPracticals(supabase, query);

    return apiSuccess(items, {
      page: query.page,
      perPage: query.perPage,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.perPage)),
      hasMore: query.offset + items.length < total
    });
  } catch (err) {
    console.error("[LabDraft API] practicals list failed:", err);
    return apiError("Could not load your practicals. Please try again.", 500, "list_failed");
  }
}

export async function POST(req: Request) {
  const auth = await guard(req, { capability: "save_practical" });
  if (!auth.ok) return guardResponse(auth);

  // Reuses the existing 200 KB body cap and JSON parsing, so the size limit
  // is enforced identically to every other route rather than reinvented.
  const body = await readJsonBody(req);
  if (!body.ok) return apiError(body.error, body.status, "invalid_body");

  const validated = validateSaveInput(body.data);
  if (!validated.ok) return apiError(validated.error, validated.status, "invalid_input");

  try {
    const supabase = await createClient();
    const saved = await savePractical(supabase, auth.viewer.userId!, validated.data);

    // Await bounded, best-effort accounting after a new write. A repeated
    // save returns the original record without charging another save unit.
    if (saved.newlyCreated) {
      await recordUsage(auth.viewer, auth.subject, { saves: 1 });
      recordAuditEventAsync("practical_saved", {
        ...auditContextFromRequest(req),
        userId: auth.viewer.userId,
        targetId: String(saved.id),
        metadata: { lab_type: validated.data.labType, title: validated.data.title }
      });
    }

    return apiSuccess(saved, undefined, saved.newlyCreated ? 201 : 200);
  } catch (err) {
    console.error("[LabDraft API] practical save failed:", err);
    return apiError("Could not save that practical. Please try again.", 500, "save_failed");
  }
}
