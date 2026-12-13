import { apiJson, checkRateLimit, getClientIp } from "@/lib/api-security";
import { GUEST } from "@/lib/auth/capabilities";
import { apiError } from "@/lib/auth/guard";
import { readDeviceIdFromRequest, requestHasSupabaseAuthCookie, resolveRateLimitSubject } from "@/lib/auth/usage";
import { getViewer } from "@/lib/auth/viewer";
import { paddleLiveMode } from "@/lib/paddle-sandbox";
import { PDF_PART_BYTES, pdfAllowancesEnabled } from "@/lib/pdf-download-config";
import { hashPdfPart, pdfGuestKey, pdfProofSecret } from "@/lib/pdf-download-proof";
import { hasSameOrigin } from "@/lib/request-origin";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";

const unavailable = () => apiError("PDF downloads are temporarily unavailable. Please try again.", 503, "pdf_unavailable");

export async function POST(request: Request) {
  if (!pdfAllowancesEnabled) return apiError("PDF accounting is disabled.", 404, "not_found");
  if (!hasSameOrigin(request)) return apiError("Invalid download origin.", 403, "invalid_origin");
  if (request.headers.get("content-type") !== "application/pdf") {
    return apiError("Expected a PDF document.", 415, "invalid_document");
  }
  const size = Number(request.headers.get("content-length"));
  if (size > PDF_PART_BYTES) return apiError("PDF download part is too large.", 413, "part_too_large");
  const receipt = request.headers.get("x-labdraft-pdf-receipt");
  if (!receipt) {
    const rate = await checkRateLimit(`pdf:${getClientIp(request)}`, false);
    if (!rate.ok) return apiError(rate.error, rate.status, "pdf_rate_limit");
  }

  const secret = pdfProofSecret();
  if (!secret || !isAdminClientConfigured()) return unavailable();
  try {
    const viewer = requestHasSupabaseAuthCookie(request) ? await getViewer() : GUEST;
    const guest = viewer.userId ? null : pdfGuestKey(secret, resolveRateLimitSubject(
      request, GUEST, await readDeviceIdFromRequest(request)
    ).key);
    const subject = viewer.userId ? `user:${viewer.userId}` : `guest:${guest}`;

    if (!request.body) return apiError("PDF download is empty.", 400, "invalid_document");
    const parts: Buffer[] = [];
    let length = 0;
    for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
      length += chunk.length;
      if (length > PDF_PART_BYTES) return apiError("PDF download part is too large.", 413, "part_too_large");
      parts.push(Buffer.from(chunk));
    }
    const final = request.headers.get("x-labdraft-pdf-final") === "1";
    const proof = hashPdfPart(Buffer.concat(parts, length), final, receipt, secret, subject);
    if (!proof) return apiError("Could not verify this PDF. Please try the download again.", 400, "invalid_document");
    if ("receipt" in proof) return apiJson(proof);

    const { data, error } = await createAdminClient().rpc("issue_pdf_download", {
      p_user_id: viewer.userId, p_guest: guest, p_fingerprint: proof.fingerprint,
      ...(paddleLiveMode() ? { p_provider: "paddle_live" } : {})
    }).abortSignal(AbortSignal.timeout(3000));
    if (error || typeof data?.allowed !== "boolean") return unavailable();
    if (!data.allowed) {
      const message = data.plan === "guest"
        ? "You’ve reached this week’s PDF allowance. Sign in or try again on Monday at 00:00 UTC."
        : "You’ve reached this week’s PDF allowance. You can still re-download an unchanged PDF or try again on Monday at 00:00 UTC.";
      return apiError(message, 429, "pdf_allowance_exhausted");
    }
    return apiJson({ ...data, fingerprint: proof.fingerprint });
  } catch {
    return unavailable();
  }
}
