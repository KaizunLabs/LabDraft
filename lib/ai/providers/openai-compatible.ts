import { PROVIDERS, type ProviderId } from "@/lib/ai/config";
import {
  classifyHttpStatus,
  classifyThrown,
  parseRetryAfterMs,
  readApiKey,
  readOpenAiContent,
  readOpenAiUsage,
  sanitizeMessage
} from "@/lib/ai/providers/base";
import type { ProviderRequest, ProviderResult } from "@/lib/ai/types";

/**
 * One `POST /chat/completions` implementation, shared by every provider that
 * speaks the OpenAI wire format (OpenRouter, NVIDIA NIM, and most
 * self-hosted gateways).
 *
 * Written against `fetch` rather than a vendor SDK deliberately: the call is
 * a single JSON POST, so an SDK would add install weight and a second error
 * taxonomy to normalize for no functional gain. Providers that genuinely
 * differ — Gemini's `generateContent`, Groq's existing SDK — keep their own
 * adapter instead of being forced through this shape.
 */

export type OpenAiCompatibleOptions = {
  /** Extra headers a specific provider requires (e.g. OpenRouter attribution). */
  extraHeaders?: Record<string, string>;
  /** Provider-specific request fields controlled by the adapter, never users. */
  extraBody?: Record<string, unknown>;
};

export async function openAiCompatibleGenerate(
  id: ProviderId,
  request: ProviderRequest,
  options: OpenAiCompatibleOptions = {}
): Promise<ProviderResult> {
  const config = PROVIDERS[id];
  const apiKey = readApiKey(id);

  // Reported as `auth` rather than thrown: a missing key is a provider
  // availability fact, and failover should move past it silently instead of
  // surfacing a crash from a backend the operator simply didn't configure.
  if (!apiKey) {
    return {
      ok: false,
      failure: { kind: "auth", message: `${config.apiKeyEnvVar} is not set` }
    };
  }

  // AbortSignal.timeout would be simpler but is not available across every
  // runtime this deploys to; an explicit controller is portable and lets the
  // timer be cleared deterministically in the finally block.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), request.timeoutMs);

  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        ...options.extraHeaders
      },
      body: JSON.stringify({
        model: config.model(),
        messages: [{ role: "user", content: request.prompt }],
        temperature: request.temperature,
        top_p: 0.9,
        max_tokens: request.maxTokens,
        stream: false,
        ...options.extraBody
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      // Body is read as text and sanitized: provider error bodies are
      // arbitrary and routinely echo request headers back.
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

    const body = await response.json();
    return {
      ok: true,
      content: readOpenAiContent(body),
      usage: readOpenAiUsage(body)
    };
  } catch (err) {
    return { ok: false, failure: classifyThrown(err) };
  } finally {
    clearTimeout(timer);
  }
}
