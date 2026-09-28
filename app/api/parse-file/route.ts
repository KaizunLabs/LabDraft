import {
  extractTextFromFile,
  MAX_UPLOAD_BYTES,
  SUPPORTED_UPLOAD_EXTENSIONS
} from "@/lib/file-extractor";
import {
  acquireSpendAndConcurrency,
  aiFailureResponse,
  checkRateLimit,
  getClientIp,
  isDuplicateRequest,
  jsonError,
  releaseConcurrent,
  safeErrorResponse,
  apiJson,
  MAX_BULK_PRACTICALS
} from "@/lib/api-security";
import { generateParsed } from "@/lib/ai/client";
import { createDeadline } from "@/lib/deadline";
import { buildParsePracticalsPrompt } from "@/lib/parse-practicals-prompt";
import { parsePracticalsPayload } from "@/lib/parse-practicals-payload";
import { startTimer } from "@/lib/timing";
import { sha256Hex } from "@/lib/rate-limit-store";

export const maxDuration = 60;

/** Cap the text we embed in the prompt — matches the paste-flow limit. */
const MAX_EXTRACTED_TEXT_CHARS = 100 * 1024;

export async function POST(req: Request) {
  const timer = startTimer();
  const deadline = createDeadline();
  const ip = getClientIp(req);

  const rate = await checkRateLimit(ip);
  timer.mark("rate_limit");
  if (!rate.ok) {
    timer.done("parse-file:denied");
    return jsonError(rate.error, rate.status);
  }

  // Validate file presence, size, and type BEFORE acquiring spend/concurrency
  // so invalid uploads don't waste budget counts or block concurrency slots.
  const contentLength = Number.parseInt(req.headers.get("content-length") ?? "", 10);
  if (Number.isFinite(contentLength) && contentLength > MAX_UPLOAD_BYTES + 4096) {
    timer.done("parse-file:too_large");
    return jsonError("File is too large (max 4 MB).", 413);
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    timer.done("parse-file:bad_request");
    return jsonError("Invalid form data.", 400);
  }
  const file = formData.get("file") as File | null;

  if (!file) {
    timer.done("parse-file:no_file");
    return jsonError("No file uploaded.", 400);
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    timer.done("parse-file:too_large");
    return jsonError("File is too large (max 4 MB).", 413);
  }

  const filename = file.name || "upload.txt";
  const ext = "." + (filename.split(".").pop()?.toLowerCase() ?? "");
  if (!(SUPPORTED_UPLOAD_EXTENSIONS as readonly string[]).includes(ext)) {
    timer.done("parse-file:unsupported_type");
    return jsonError("Unsupported file type.", 415);
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  timer.mark("file_read");

  // Same double-submit suppression as the JSON routes — the "body" here is
  // the uploaded file, so hash its bytes (plus name for cheap distinction).
  if (await isDuplicateRequest(ip, `${filename}:${sha256Hex(buffer)}`)) {
    timer.done("parse-file:denied");
    return jsonError("Too many requests. Please wait and try again.", 429);
  }
  timer.mark("duplicate_check");

  // Now that the file is validated, acquire the spend budget and concurrency slot.
  const spend = await acquireSpendAndConcurrency(ip);
  timer.mark("preflight_spend");
  if (!spend.ok) {
    timer.done("parse-file:denied");
    return jsonError(spend.error, spend.status);
  }

  try {

    // Extract text from the uploaded file
    let text = "";
    try {
      text = await extractTextFromFile(buffer, filename);
    } catch (err) {
      timer.done("parse-file:extraction_failed");
      return jsonError(err instanceof Error ? err.message : "Failed to extract text from file.", 422);
    }
    timer.mark("file_extraction");

    if (!text.trim()) {
      timer.done("parse-file:empty_text");
      return jsonError("No text content could be extracted from this file.", 422);
    }

    let truncated = false;
    if (text.length > MAX_EXTRACTED_TEXT_CHARS) {
      text = text.slice(0, MAX_EXTRACTED_TEXT_CHARS);
      truncated = true;
    }

    const prompt = buildParsePracticalsPrompt(text, "file");

    const aiResult = await generateParsed(
      prompt,
      { temperature: 0.2, maxTokens: 8192 },
      parsePracticalsPayload,
      deadline,
      timer.mark,
      "validation"
    );

    if (!aiResult.ok) {
      timer.done("parse-file:ai_failed");
      return aiFailureResponse(aiResult.timedOut, aiResult.exhausted, aiResult.rejected);
    }

    const parsed = aiResult.data;
    const practicals = (parsed.practicals ?? []).filter(
      (p) =>
        typeof p?.number === "number" &&
        Number.isFinite(p.number) &&
        p.number > 0 &&
        typeof p?.aim === "string" &&
        p.aim.trim().length > 0
    );

    if (practicals.length === 0) {
      timer.done("parse-file:empty");
      return jsonError("No practical aims could be detected in this file.", 422);
    }

    if (practicals.length > MAX_BULK_PRACTICALS) {
      timer.done("parse-file:too_many");
      return jsonError(`Too many practicals detected (Max allowed is ${MAX_BULK_PRACTICALS}).`, 400);
    }

    practicals.sort((a, b) => a.number - b.number);

    const confidence = parsed.confidence === "high" ? "high" : "low";
    let reason = parsed.reason || "";
    if (truncated) {
      reason = `Document was very large; only the first part was read. ${reason}`.trim();
    }

    timer.done("parse-file:ok");
    return apiJson({ practicals, confidence: truncated ? "low" : confidence, reason }, 200);
  } catch (err) {
    timer.done("parse-file:error");
    return safeErrorResponse(err);
  } finally {
    await releaseConcurrent(ip);
  }
}
