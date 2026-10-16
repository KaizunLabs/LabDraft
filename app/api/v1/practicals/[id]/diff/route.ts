import { apiError, guard, guardResponse } from "@/lib/auth/guard";
import { isUuid } from "@/lib/practicals/validation";

/**
 * /api/v1/practicals/[id]/diff — GET  ·  RESERVED, not implemented
 *
 * Requirement 4 asks for the API structure to be reserved for revision
 * comparison without building the comparison itself. This is that
 * reservation, made concrete rather than left as a note in a document:
 *
 *   GET /api/v1/practicals/[id]/diff?from=<versionId>&to=<versionId>
 *
 * `[id]` identifies the lineage; `from` and `to` are revision ids taken from
 * GET /versions, which already returns everything a diff UI needs to offer
 * the choice.
 *
 * Deliberately a real route returning 501 rather than a comment somewhere:
 * the path, the parameter names and the authorization posture are pinned now,
 * so building the diff later is filling in a body rather than designing an
 * endpoint. A client can also feature-detect it instead of guessing.
 *
 * Authorization and validation are already wired, so the eventual
 * implementation cannot ship without them — the guard runs BEFORE the 501, so
 * an unauthenticated probe gets 401 and learns nothing about what exists here.
 *
 * When implemented, the diff is computed from the two `generated_result`
 * payloads on demand. Nothing is precomputed or stored: a stored diff
 * duplicates content that already exists in both revisions and goes stale.
 */

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await guard(req, { capability: "view_history", requireAuth: true });
  if (!auth.ok) return guardResponse(auth);

  if (!isUuid((await params).id)) return apiError("Practical not found.", 404, "not_found");

  return apiError(
    "Revision comparison isn't available yet.",
    501,
    "not_implemented"
  );
}
