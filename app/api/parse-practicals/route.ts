import {
  callGroqChat,
  checkRateLimit,
  getClientIp,
  getGroqApiKey,
  groqFailureResponse,
  isDuplicateRequest,
  jsonError,
  MAX_BULK_PRACTICALS,
  readJsonBody,
  releaseConcurrent,
  safeErrorResponse,
  tryAcquireConcurrent,
  validateParsePracticalsInput,
  apiJson
} from "@/lib/api-security";

function extractJson(text: string): string {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/i, "");
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) return cleaned.slice(firstBrace, lastBrace + 1);
  return cleaned;
}

type ParsedPractical = { number: number; aim: string };

export async function POST(req: Request) {
  const ip = getClientIp(req);

  const rate = checkRateLimit(ip);
  if (!rate.ok) return jsonError(rate.error, rate.status);

  const bodyResult = await readJsonBody(req);
  if (!bodyResult.ok) return jsonError(bodyResult.error, bodyResult.status);

  if (isDuplicateRequest(ip, bodyResult.text)) {
    return jsonError("Too many requests. Please wait and try again.", 429);
  }

  const validated = validateParsePracticalsInput(bodyResult.data);
  if (!validated.ok) return jsonError(validated.error, validated.status);

  const concurrent = tryAcquireConcurrent(ip);
  if (!concurrent.ok) return jsonError(concurrent.error, concurrent.status);

  try {
    const { text } = validated;
    const apiKey = getGroqApiKey();

    const prompt = `
You parse lab practical descriptions from free-form text.

Input text (may contain lines like "Practical 1: ..." or "Practical 2: ..." or similar):
${text}

Return ONLY valid JSON (no markdown, no backticks) with this exact shape:
{
  "practicals": [
    { "number": 1, "aim": "full aim text for practical 1" },
    { "number": 2, "aim": "full aim text for practical 2" }
  ]
}

Rules:
- Extract one entry per practical in order.
- "number" must be the practical number (integer, starting from 1 if unclear).
- "aim" must be the full aim text for that practical only.
- If a line has no "Practical N:" prefix but clearly lists multiple aims, split sensibly.
`.trim();

    const groqResult = await callGroqChat(apiKey, {
      model: "llama-3.3-70b-versatile",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.3,
      max_tokens: 4096
    });

    if (!groqResult.ok) {
      return groqFailureResponse(groqResult.timedOut);
    }

    const jsonText = extractJson(groqResult.content);
    const parsed = JSON.parse(jsonText) as { practicals?: ParsedPractical[] };

    if (!Array.isArray(parsed?.practicals)) {
      return jsonError("Something went wrong. Please try again.", 502);
    }

    const practicals = parsed.practicals.filter(
      (p) =>
        typeof p?.number === "number" &&
        Number.isFinite(p.number) &&
        p.number > 0 &&
        typeof p?.aim === "string" &&
        p.aim.trim().length > 0
    );

    if (practicals.length === 0) {
      return jsonError("Invalid input provided.", 422);
    }

    if (practicals.length > MAX_BULK_PRACTICALS) {
      return jsonError("Invalid input provided.", 400);
    }

    practicals.sort((a, b) => a.number - b.number);

    return apiJson({ practicals }, 200);
  } catch (err) {
    return safeErrorResponse(err);
  } finally {
    releaseConcurrent(ip);
  }
}
