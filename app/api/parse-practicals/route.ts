import { generateParsed } from "@/lib/ai/client";
import { createDeadline } from "@/lib/deadline";
import { buildParsePracticalsPrompt } from "@/lib/parse-practicals-prompt";
import { parsePracticalsPayload } from "@/lib/parse-practicals-payload";
import { startTimer } from "@/lib/timing";
import {
  acquireSpendAndConcurrency,
  aiFailureResponse,
  checkRateLimit,
  getClientIp,
  isDuplicateRequest,
  jsonError,
  MAX_BULK_PRACTICALS,
  readJsonBody,
  releaseConcurrent,
  safeErrorResponse,
  validateParsePracticalsInput,
  apiJson
} from "@/lib/api-security";

export async function POST(req: Request) {
  const timer = startTimer();
  const deadline = createDeadline();
  const ip = getClientIp(req);

  const [rate, bodyResult] = await Promise.all([checkRateLimit(ip), readJsonBody(req)]);
  timer.mark("preflight_io");
  if (!rate.ok) {
    timer.done("parse-practicals:denied");
    return jsonError(rate.error, rate.status);
  }
  if (!bodyResult.ok) {
    timer.done("parse-practicals:denied");
    return jsonError(bodyResult.error, bodyResult.status);
  }

  const duplicate = await isDuplicateRequest(ip, bodyResult.text);
  timer.mark("duplicate_check");
  if (duplicate) {
    timer.done("parse-practicals:denied");
    return jsonError("Too many requests. Please wait and try again.", 429);
  }

  const validated = validateParsePracticalsInput(bodyResult.data);
  timer.mark("validation");
  if (!validated.ok) {
    timer.done("parse-practicals:denied");
    return jsonError(validated.error, validated.status);
  }

  const spend = await acquireSpendAndConcurrency(ip);
  timer.mark("preflight_spend");
  if (!spend.ok) {
    timer.done("parse-practicals:denied");
    return jsonError(spend.error, spend.status);
  }

  try {
    const { text } = validated;
    const prompt = buildParsePracticalsPrompt(text, "pasted");

    const aiResult = await generateParsed(
      prompt,
      { temperature: 0.2, maxTokens: 8192 },
      parsePracticalsPayload,
      deadline,
      timer.mark,
      "validation"
    );

    if (!aiResult.ok) {
      timer.done("parse-practicals:ai_failed");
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
      timer.done("parse-practicals:empty");
      return jsonError("Invalid input provided.", 422);
    }

    if (practicals.length > MAX_BULK_PRACTICALS) {
      timer.done("parse-practicals:too_many");
      return jsonError("Invalid input provided.", 400);
    }

    practicals.sort((a, b) => a.number - b.number);

    const confidence = parsed.confidence === "high" ? "high" : "low";
    const reason = parsed.reason || "";

    timer.done("parse-practicals:ok");
    return apiJson({ practicals, confidence, reason }, 200);
  } catch (err) {
    timer.done("parse-practicals:error");
    return safeErrorResponse(err);
  } finally {
    await releaseConcurrent(ip);
  }
}
