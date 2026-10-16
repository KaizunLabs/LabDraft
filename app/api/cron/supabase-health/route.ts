import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MIN_CRON_SECRET_LENGTH = 16;

function jsonResponse(body: unknown, status: number): Response {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
      Pragma: "no-cache",
      Expires: "0"
    }
  });
}

function constantTimeEquals(a: string, b: string): boolean {
  const length = Math.max(a.length, b.length);
  let mismatch = a.length === b.length ? 0 : 1;
  for (let index = 0; index < length; index++) {
    mismatch |= (a.charCodeAt(index) || 0) ^ (b.charCodeAt(index) || 0);
  }
  return mismatch === 0;
}

function isAuthorizedCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || secret.length < MIN_CRON_SECRET_LENGTH) return false;

  const authorization = request.headers.get("authorization");
  if (!authorization) return false;

  return constantTimeEquals(authorization, `Bearer ${secret}`);
}

/**
 * Daily read-only database health request invoked by Vercel Cron.
 *
 * The normal anon-key server client is intentional: subject_branches is a
 * public catalog protected by forced RLS and grants SELECT-only access to the
 * anon role. This route neither needs nor uses a user session or service-role
 * credentials, and it performs no write.
 */
export async function GET(request: Request): Promise<Response> {
  if (!isAuthorizedCronRequest(request)) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.from("subject_branches").select("id").limit(1);

    if (error) {
      console.error("[LabDraft Cron] Supabase database health read failed.");
      return jsonResponse({ error: "Database health check failed" }, 503);
    }

    return jsonResponse({ ok: true }, 200);
  } catch {
    console.error("[LabDraft Cron] Supabase database health request could not be completed.");
    return jsonResponse({ error: "Database health check failed" }, 503);
  }
}
