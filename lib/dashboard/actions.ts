"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";

import { redirect } from "next/navigation";

import { recordAuditEventAsync, type AuditContext } from "@/lib/auth/audit";
import { guardAction } from "@/lib/auth/guard";
import { safeRedirectPath } from "@/lib/supabase/safe-redirect";
import {
  resolveLineage,
  restore,
  restoreVersion,
  setFavorite,
  softDelete,
  touchLastOpened
} from "@/lib/practicals/repository";
import { isUuid } from "@/lib/practicals/validation";
import { createClient } from "@/lib/supabase/server";

/**
 * Server Actions for the dashboard library.
 *
 * These exist so the library's buttons need **no client-side JavaScript**
 * (requirement 6). Each action is invoked by a plain `<form action={...}>`;
 * Next posts it, runs this code on the server, and re-renders. The page works
 * with JavaScript disabled, and the dashboard's bundle stays near zero.
 *
 * The alternative — a client component calling the /api/v1 routes with fetch —
 * would pull React state, an HTTP client and error handling into the bundle to
 * do what a form already does.
 *
 * Every action follows the same four steps, in this order:
 *
 *   1. `guardAction()` — the same capability layer the API routes use. Never a
 *      role comparison.
 *   2. Resolve the lineage. RLS makes another user's practical invisible, so a
 *      missing row and someone else's row are the same outcome.
 *   3. Mutate through the repository, which runs as the user with RLS in force.
 *   4. Audit, then revalidate the affected paths.
 *
 * Errors are returned as values rather than thrown. A thrown error in a Server
 * Action surfaces as an opaque digest in production, which tells the user
 * nothing.
 */

export type ActionResult = { ok: true } | { ok: false; error: string };

const GENERIC_FAILURE: ActionResult = {
  ok: false,
  error: "That didn't work. Please try again."
};

const NOT_FOUND: ActionResult = { ok: false, error: "Practical not found." };

/** IP and user agent for the audit trail, from the incoming request headers. */
async function auditContextFromHeaders(): Promise<Pick<AuditContext, "ipAddress" | "userAgent">> {
  const h = await headers();
  return {
    // Same precedence as lib/api-security.ts: x-real-ip is platform-set on
    // Vercel and cannot be spoofed, unlike appended x-forwarded-for entries.
    ipAddress: h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? null,
    userAgent: h.get("user-agent")
  };
}

/** Refreshes both the library and the detail page after a mutation. */
function revalidateLibrary(lineageId?: string) {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/practicals");
  if (lineageId) revalidatePath(`/dashboard/practicals/${lineageId}`);
}

/**
 * Adapts a result-returning implementation to what `<form action>` accepts.
 *
 * React types a form action as returning `void`, and the usual way to surface
 * a failure — `useFormState` — requires a client component, which would put
 * JavaScript back into a page built specifically to avoid it.
 *
 * So a failure redirects back to the originating page with the message in a
 * query parameter, which the page renders as a banner. That keeps error
 * reporting working with JavaScript disabled.
 *
 * `returnTo` comes from a hidden form field and is therefore attacker-
 * controllable in exactly the way /auth/callback's `next` is, so it goes
 * through the same `safeRedirectPath` guard. Without that, a crafted form
 * could turn a failed favourite into an open redirect.
 *
 * `redirect()` signals by throwing, so it is deliberately called outside the
 * implementations' own try/catch — a catch there would swallow it and the
 * navigation would silently not happen.
 */
async function runAction(
  formData: FormData,
  impl: (formData: FormData) => Promise<ActionResult>
): Promise<void> {
  const result = await impl(formData);
  if (result.ok) return;

  const back = safeRedirectPath(
    String(formData.get("returnTo") ?? ""),
    "/dashboard/practicals"
  );
  // Resolved against a throwaway origin purely to split path from query; only
  // the relative portion is ever used.
  const url = new URL(back, "http://localhost");
  url.searchParams.set("error", result.error);
  redirect(`${url.pathname}${url.search}`);
}

export async function toggleFavoriteAction(formData: FormData): Promise<void> {
  return runAction(formData, doToggleFavorite);
}

export async function softDeleteAction(formData: FormData): Promise<void> {
  return runAction(formData, doSoftDelete);
}

export async function restoreFromTrashAction(formData: FormData): Promise<void> {
  return runAction(formData, doRestoreFromTrash);
}

export async function restoreRevisionAction(formData: FormData): Promise<void> {
  return runAction(formData, doRestoreRevision);
}

async function doToggleFavorite(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const next = String(formData.get("next") ?? "") === "true";

  const auth = await guardAction({ capability: "use_favorites" });
  if (!auth.ok) return { ok: false, error: auth.error };
  if (!isUuid(id)) return NOT_FOUND;

  try {
    const supabase = await createClient();
    const lineage = await resolveLineage(supabase, id);
    if (!lineage) return NOT_FOUND;

    await setFavorite(supabase, lineage, next);

    recordAuditEventAsync(next ? "practical_favorited" : "practical_unfavorited", {
      ...(await auditContextFromHeaders()),
      userId: auth.viewer.userId,
      targetId: lineage
    });

    revalidateLibrary(lineage);
    return { ok: true };
  } catch (err) {
    console.error("[LabDraft Dashboard] favourite action failed:", err);
    return GENERIC_FAILURE;
  }
}

async function doSoftDelete(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");

  const auth = await guardAction({ capability: "save_practical" });
  if (!auth.ok) return { ok: false, error: auth.error };
  if (!isUuid(id)) return NOT_FOUND;

  try {
    const supabase = await createClient();
    const lineage = await resolveLineage(supabase, id);
    if (!lineage) return NOT_FOUND;

    // Soft only — migration 009 withdrew the owner's DELETE policy, so a
    // permanent delete is not reachable from any user action.
    await softDelete(supabase, lineage);

    recordAuditEventAsync("practical_deleted", {
      ...(await auditContextFromHeaders()),
      userId: auth.viewer.userId,
      targetId: lineage,
      metadata: { soft: true }
    });

    revalidateLibrary(lineage);
    return { ok: true };
  } catch (err) {
    console.error("[LabDraft Dashboard] delete action failed:", err);
    return GENERIC_FAILURE;
  }
}

async function doRestoreFromTrash(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");

  const auth = await guardAction({ capability: "save_practical" });
  if (!auth.ok) return { ok: false, error: auth.error };
  if (!isUuid(id)) return NOT_FOUND;

  try {
    const supabase = await createClient();
    const lineage = await resolveLineage(supabase, id);
    if (!lineage) return NOT_FOUND;

    await restore(supabase, lineage);

    recordAuditEventAsync("practical_restored", {
      ...(await auditContextFromHeaders()),
      userId: auth.viewer.userId,
      targetId: lineage
    });

    revalidateLibrary(lineage);
    return { ok: true };
  } catch (err) {
    console.error("[LabDraft Dashboard] restore action failed:", err);
    return GENERIC_FAILURE;
  }
}

/**
 * Reverts to an older revision by appending a new one.
 *
 * `versionId` is the revision to restore FROM. History is never truncated —
 * see restore_practical_version in migration 012.
 */
async function doRestoreRevision(formData: FormData): Promise<ActionResult> {
  const versionId = String(formData.get("versionId") ?? "");

  const auth = await guardAction({ capability: "save_practical" });
  if (!auth.ok) return { ok: false, error: auth.error };
  if (!isUuid(versionId)) return NOT_FOUND;

  try {
    const supabase = await createClient();
    const created = await restoreVersion(supabase, versionId, null);
    if (!created) return NOT_FOUND;

    const lineage = (created.parent_practical_id as string | null) ?? (created.id as string);

    recordAuditEventAsync("revision_restored", {
      ...(await auditContextFromHeaders()),
      userId: auth.viewer.userId,
      targetId: String(created.id),
      metadata: {
        restored_from: versionId,
        new_version: Number(created.version_number)
      }
    });

    revalidateLibrary(lineage);
    return { ok: true };
  } catch (err) {
    console.error("[LabDraft Dashboard] revision restore failed:", err);
    return GENERIC_FAILURE;
  }
}

/**
 * Records that a practical was opened (requirement 5).
 *
 * Called from the detail page render rather than from a form. Both writes are
 * best-effort: a failure to stamp `last_opened_at` or to append an audit line
 * must not stop the user reading their own practical.
 */
export async function recordOpen(lineageId: string, userId: string | null): Promise<void> {
  try {
    const supabase = await createClient();
    void touchLastOpened(supabase, lineageId);

    recordAuditEventAsync("practical_opened", {
      ...(await auditContextFromHeaders()),
      userId,
      targetId: lineageId
    });
  } catch {
    /* non-essential */
  }
}
