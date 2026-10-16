import { auditContextFromRequest, recordAuditEventAsync } from "@/lib/auth/audit";
import { apiError, apiSuccess, guard, guardResponse } from "@/lib/auth/guard";
import { resolveLineage, setFavorite } from "@/lib/practicals/repository";
import { isUuid } from "@/lib/practicals/validation";
import { createClient } from "@/lib/supabase/server";

/**
 * /api/v1/practicals/[id]/favorite
 *
 *   POST    mark as favourite
 *   DELETE  unmark
 *
 * A sub-resource rather than a field on PATCH, deliberately: PATCH appends a
 * new version, and starring something is not an edit to its content. Routing
 * it through PATCH would mint a revision every time a user clicked a star and
 * bury the real history.
 *
 * Gated on `use_favorites`, not `save_practical` — they are separate
 * capabilities in the matrix and a future tier could hold one without the
 * other.
 */

export const dynamic = "force-dynamic";

async function toggle(req: Request, id: string, isFavorite: boolean) {
  const auth = await guard(req, { capability: "use_favorites" });
  if (!auth.ok) return guardResponse(auth);
  if (!isUuid(id)) return apiError("Practical not found.", 404, "not_found");

  try {
    const supabase = await createClient();
    const lineage = await resolveLineage(supabase, id);
    if (!lineage) return apiError("Practical not found.", 404, "not_found");

    // Applied across the whole lineage so the newest version — the one the
    // list renders — always carries the right state without a join.
    await setFavorite(supabase, lineage, isFavorite);

    // Distinct enum values (migration 012) rather than practical_saved with a
    // metadata discriminator, so "how many favourites this week" is an
    // index-backed equality instead of a JSON predicate.
    recordAuditEventAsync(isFavorite ? "practical_favorited" : "practical_unfavorited", {
      ...auditContextFromRequest(req),
      userId: auth.viewer.userId,
      targetId: lineage
    });

    return apiSuccess({ id: lineage, isFavorite });
  } catch (err) {
    console.error("[LabDraft API] favorite toggle failed:", err);
    return apiError("Could not update that practical.", 500, "favorite_failed");
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return toggle(req, (await params).id, true);
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return toggle(req, (await params).id, false);
}
