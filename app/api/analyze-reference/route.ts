import { analyzeReferencePdf } from "@/lib/reference-analyzer";
import {
  checkRateLimit,
  getClientIp,
  jsonError,
  apiJson,
  safeErrorResponse
} from "@/lib/api-security";
import { startTimer } from "@/lib/timing";

export const maxDuration = 30;

// 4 MB, not 10: Vercel caps a serverless function's request body at ~4.5 MB
// and rejects anything larger with its own HTML 413 — before this handler
// runs. A 10 MB limit therefore advertised a size that could never arrive,
// and the rejection surfaced to the client as an HTML-parse failure rather
// than this route's JSON error. Keep this under the platform cap.
const MAX_PDF_BYTES = 4 * 1024 * 1024; // 4 MB

export async function POST(req: Request) {
  const timer = startTimer();
  const ip = getClientIp(req);

  const rate = await checkRateLimit(ip);
  timer.mark("rate_limit");
  if (!rate.ok) {
    timer.done("analyze-reference:denied");
    return jsonError(rate.error, rate.status);
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    timer.done("analyze-reference:bad_request");
    return jsonError("Invalid form data.", 400);
  }

  const file = formData.get("file") as File | null;
  if (!file) {
    timer.done("analyze-reference:no_file");
    return jsonError("No reference file uploaded.", 400);
  }

  if (file.size > MAX_PDF_BYTES) {
    timer.done("analyze-reference:too_large");
    return jsonError("Reference PDF is too large (max 4 MB).", 413);
  }

  const filename = file.name || "reference.pdf";
  const ext = filename.split(".").pop()?.toLowerCase();
  if (ext !== "pdf") {
    timer.done("analyze-reference:unsupported_type");
    return jsonError("Only PDF documents (.pdf) can be used as a reference.", 415);
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  timer.mark("file_read");

  try {
    const { profile, rawTextSnippet } = await analyzeReferencePdf(buffer, filename);
    timer.done("analyze-reference:ok");

    return apiJson(
      {
        ok: true,
        profile,
        summary: {
          institution: profile.branding.institutionName,
          layout: `${profile.layout.pageSize} ${profile.layout.headerStyle} header`,
          sections: profile.sections,
          terminalOs: profile.visuals.terminalOs,
          codeFont: profile.typography.codeFont
        },
        snippet: rawTextSnippet.slice(0, 200)
      },
      200
    );
  } catch (err) {
    timer.done("analyze-reference:error");
    return jsonError(
      err instanceof Error ? err.message : "Failed to analyze reference PDF.",
      422
    );
  }
}
