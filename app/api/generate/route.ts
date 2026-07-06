import type { GeminiLanguage, GeminiPracticalResult } from "@/lib/gemini";
import { getLanguagePromptHint } from "@/lib/gemini";
import {
  callGroqChat,
  checkRateLimit,
  getClientIp,
  getGroqApiKey,
  groqFailureResponse,
  isDuplicateRequest,
  jsonError,
  readJsonBody,
  releaseConcurrent,
  safeErrorResponse,
  tryAcquireConcurrent,
  validateGenerateInput,
  apiJson
} from "@/lib/api-security";

function extractJson(text: string): string {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/i, "");
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) return cleaned.slice(firstBrace, lastBrace + 1);
  return cleaned;
}

export async function POST(req: Request) {
  const ip = getClientIp(req);

  const rate = checkRateLimit(ip);
  if (!rate.ok) return jsonError(rate.error, rate.status);

  const bodyResult = await readJsonBody(req);
  if (!bodyResult.ok) return jsonError(bodyResult.error, bodyResult.status);

  if (isDuplicateRequest(ip, bodyResult.text)) {
    return jsonError("Too many requests. Please wait and try again.", 429);
  }

  const validated = validateGenerateInput(bodyResult.data);
  if (!validated.ok) return jsonError(validated.error, validated.status);

  const concurrent = tryAcquireConcurrent(ip);
  if (!concurrent.ok) return jsonError(concurrent.error, concurrent.status);

  try {
    const { subject, practicalNumber, aim, language } = validated.data;
    const apiKey = getGroqApiKey();
    const languageHint = getLanguagePromptHint(language as GeminiLanguage);

    const prompt = `
You are an expert lab instructor. Generate a complete, well-structured lab practical manual.

Inputs:
- Subject: ${subject}
- Practical Number: ${practicalNumber}
- Aim: ${aim}
- Programming Language: ${language}

Requirements:
- Output MUST be valid JSON only (no markdown, no backticks), matching this schema exactly:
{
  "aim": string,
  "theory": string (200-300 words),
  "algorithm": string (step-by-step; use numbered steps like "1. ...\\n2. ..."),
  "code": string (properly formatted code only; no markdown fences),
  "expectedOutput": string,
  "conclusion": string
}
- The "aim" field should align closely with the provided Aim.
- The "theory" field must be 200-300 words.
- The code must compile/run as appropriate for the chosen language.
- The "expectedOutput" must be realistic for the given task and language.

Language guidance: ${languageHint}
`.trim();

    const groqResult = await callGroqChat(apiKey, {
      model: "llama-3.3-70b-versatile",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.7,
      max_tokens: 4096
    });

    if (!groqResult.ok) {
      return groqFailureResponse(groqResult.timedOut);
    }

    const jsonText = extractJson(groqResult.content);
    const parsed = JSON.parse(jsonText) as GeminiPracticalResult;

    if (
      typeof parsed?.aim !== "string" ||
      typeof parsed?.theory !== "string" ||
      typeof parsed?.algorithm !== "string" ||
      typeof parsed?.code !== "string" ||
      typeof parsed?.expectedOutput !== "string" ||
      typeof parsed?.conclusion !== "string"
    ) {
      return jsonError("Something went wrong. Please try again.", 502);
    }

    return apiJson(parsed, 200);
  } catch (err) {
    return safeErrorResponse(err);
  } finally {
    releaseConcurrent(ip);
  }
}
