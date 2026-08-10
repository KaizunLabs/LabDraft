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

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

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
    return jsonError("Reference PDF is too large (max 10 MB).", 413);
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
