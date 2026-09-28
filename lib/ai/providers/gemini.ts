import { PROVIDERS } from "@/lib/ai/config";
import {
  classifyHttpStatus,
  classifyThrown,
  defineProvider,
  parseRetryAfterMs,
  readApiKey,
  sanitizeMessage
} from "@/lib/ai/providers/base";
import { registerProvider } from "@/lib/ai/registry-store";
import type { ProviderRequest, ProviderResult, TokenUsage } from "@/lib/ai/types";

/**
 * Google Gemini provider, via the Generative Language REST API.
 *
 * Gemini does not speak the OpenAI wire format — it uses
 * `:generateContent` with `contents[].parts[]` and `generationConfig` — so it
 * gets its own adapter rather than being forced through the shared
 * OpenAI-compatible transport. Written against `fetch` for the same reason
 * that transport is: one JSON POST does not justify an SDK dependency.
 *
 * The API key travels in the `x-goog-api-key` header rather than the `?key=`
 * query parameter Google's docs often show — a URL-embedded credential ends
 * up in access logs and error messages, which is exactly what the log
 * sanitizer exists to prevent.
 */

type GeminiPart = {
  text?: string;
  /** Thought summaries/reasoning are never user-facing or fed into JSON parsers. */
  thought?: boolean;
  /** Opaque metadata only. This app makes single-turn calls and does not reuse it. */
  thoughtSignature?: string;
};
type GeminiCandidate = { content?: { parts?: GeminiPart[] }; finishReason?: string };
type GeminiResponse = {
  candidates?: GeminiCandidate[];
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
  promptFeedback?: { blockReason?: string };
};

/** Joins every text part of the first candidate. Gemini may split a single
 *  logical answer across parts, so concatenating is required — reading only
 *  `parts[0]` silently truncates. */
function readContent(body: GeminiResponse): string {
  const parts = body.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts.filter((part) => part.thought !== true).map((part) => part.text ?? "").join("");
}

function readUsage(body: GeminiResponse): TokenUsage | undefined {
  const usage = body.usageMetadata;
  if (!usage) return undefined;
  return {
    promptTokens: usage.promptTokenCount,
    completionTokens: usage.candidatesTokenCount,
    totalTokens: usage.totalTokenCount
  };
}

async function generate(request: ProviderRequest): Promise<ProviderResult> {
  const config = PROVIDERS.gemini;
  const apiKey = readApiKey("gemini");

  if (!apiKey) {
    return {
      ok: false,
      failure: { kind: "auth", message: `${config.apiKeyEnvVar} is not set` }
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), request.timeoutMs);

  try {
    const model = config.model();
    const response = await fetch(
      `${config.baseUrl}/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: request.prompt }] }],
          // Gemini 3.8 deprecates the legacy sampling fields. Preserve them for
          // an explicitly paid-enabled older override, but keep the production
          // model request on the documented shape.
          generationConfig: model.startsWith("gemini-3.")
            ? { maxOutputTokens: request.maxTokens }
            : {
                temperature: request.temperature,
                topP: 0.9,
                maxOutputTokens: request.maxTokens
              }
        }),
        signal: controller.signal
      }
    );

    if (!response.ok) {
      const detail = sanitizeMessage(await response.text().catch(() => ""));
      return {
        ok: false,
        failure: {
          kind: classifyHttpStatus(response.status, detail),
          status: response.status,
          retryAfterMs: parseRetryAfterMs(response.headers),
          message: `${response.status} ${detail}`.trim()
        }
      };
    }

    const body = (await response.json()) as GeminiResponse;

    // A safety block is specific to this provider and prompt. Respect the
    // refusal here, then let the gateway try another approved provider.
    const blockReason = body.promptFeedback?.blockReason;
    const finishReason = body.candidates?.[0]?.finishReason;
    if (blockReason || finishReason === "SAFETY" || finishReason === "PROHIBITED_CONTENT") {
      return {
        ok: false,
        failure: { kind: "policy", message: `blocked by provider policy (${blockReason ?? finishReason})` }
      };
    }

    return { ok: true, content: readContent(body), usage: readUsage(body) };
  } catch (err) {
    return { ok: false, failure: classifyThrown(err) };
  } finally {
    clearTimeout(timer);
  }
}

export const geminiProvider = defineProvider({ id: "gemini", generate });

registerProvider(geminiProvider);
