import Groq from "groq-sdk";
import { PROVIDERS } from "@/lib/ai/config";
import { defineProvider, parseRetryAfterMs, readApiKey, sanitizeMessage } from "@/lib/ai/providers/base";
import { registerProvider } from "@/lib/ai/registry-store";
import type { ProviderFailure, ProviderRequest, ProviderResult } from "@/lib/ai/types";

/**
 * Groq provider — the app's default backend, running Llama on Groq's LPUs.
 *
 * The one provider that keeps a vendor SDK rather than using the shared
 * OpenAI-compatible transport: `groq-sdk` is already a dependency, this path
 * carries all of the app's production traffic, and its behaviour is pinned by
 * existing tests. Swapping it to raw fetch would be churn against the most
 * load-bearing code path for no functional gain.
 *
 * This file is the ONLY place that imports `groq-sdk`.
 */

/** Statuses that mean the request itself can never succeed. Mirrors
 *  classifyHttpStatus in base.ts; kept as an explicit set here because the
 *  SDK surfaces status via typed error classes rather than a raw response. */
function classifyGroqError(err: unknown): ProviderFailure {
  const message = sanitizeMessage(err instanceof Error ? err.message : String(err));

  // `AbortError` covers the caller-side abort path; the SDK's own timeout
  // surfaces as APIConnectionTimeoutError.
  if (err instanceof Groq.APIConnectionTimeoutError || (err instanceof Error && err.name === "AbortError")) {
    return { kind: "timeout", message };
  }

  if (err instanceof Groq.RateLimitError) {
    return {
      kind: "rate_limit",
      status: err.status,
      retryAfterMs: parseRetryAfterMs(err.headers),
      message
    };
  }

  const status = err instanceof Groq.APIError ? err.status : undefined;
  if (status === 401 || status === 403) return { kind: "auth", status, message };
  if (status === 400 || status === 422) return { kind: "permanent", status, message };
  if (status === 404 || status === 502 || status === 503 || status === 504) {
    return { kind: "unavailable", status, message };
  }

  // A connection error (no status) or any 5xx: worth another attempt, and
  // worth failing over.
  return { kind: "transient", status, message };
}

let client: Groq | null = null;
let clientKey: string | null = null;

function getClient(apiKey: string): Groq {
  // Rebuild if the key changed (tests, credential rotation) rather than
  // caching a client bound to a stale credential.
  if (!client || clientKey !== apiKey) {
    client = new Groq({
      apiKey,
      // Retry and failover belong to the layers above; SDK-level retries on
      // top would silently stack attempts past the route's execution budget.
      maxRetries: 0
    });
    clientKey = apiKey;
  }
  return client;
}

async function generate(request: ProviderRequest): Promise<ProviderResult> {
  const apiKey = readApiKey("groq");
  if (!apiKey) {
    return {
      ok: false,
      failure: { kind: "auth", message: `${PROVIDERS.groq.apiKeyEnvVar} is not set` }
    };
  }

  try {
    // Low temperature + tight top_p: lab manuals are structured JSON-mode
    // output, so determinism beats variety (uniqueness comes from the
    // prompt-level randomization in the generate route, not sampling).
    const completion = await getClient(apiKey).chat.completions.create(
      {
        model: PROVIDERS.groq.model(),
        messages: [{ role: "user", content: request.prompt }],
        temperature: request.temperature,
        top_p: 0.9,
        max_tokens: request.maxTokens,
        stream: false
      },
      { timeout: request.timeoutMs }
    );

    // Usage is best-effort: present on real responses, absent under test, so
    // every field is optional and nothing downstream may depend on it.
    const usage = completion.usage
      ? {
          promptTokens: completion.usage.prompt_tokens,
          completionTokens: completion.usage.completion_tokens,
          totalTokens: completion.usage.total_tokens
        }
      : undefined;

    return { ok: true, content: completion.choices[0]?.message?.content ?? "", usage };
  } catch (err) {
    return { ok: false, failure: classifyGroqError(err) };
  }
}

export const groqProvider = defineProvider({ id: "groq", generate });

registerProvider(groqProvider);
