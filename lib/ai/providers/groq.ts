import Groq from "groq-sdk";
import type { AiProvider, ProviderFailure, ProviderRequest, ProviderResult } from "@/lib/ai/types";

/**
 * Groq provider — the app's only active AI backend. Runs Llama on Groq's
 * LPUs via the official SDK.
 *
 * This file is the ONLY place in the codebase that imports `groq-sdk` or
 * knows a Groq-specific type exists. Everything above it works against the
 * normalized `AiProvider` contract, which is what lets a second provider be
 * added later without touching the retry loop or any route.
 *
 * Deliberately does no retrying, no budget arithmetic, and no logging: it
 * makes one call and reports what happened. See lib/ai/types.ts for why.
 */

/** Override via AI_MODEL to use a different Groq-served model. Read lazily so
 *  the value reflects the environment at call time (and so importing this
 *  module never depends on env being populated yet). */
function resolveModel(): string {
  return process.env.AI_MODEL || "llama-3.3-70b-versatile";
}

/** HTTP statuses that mean "this exact request can never succeed" — retrying
 *  them wastes a full extra call to the provider for no chance of a
 *  different outcome. 429 is deliberately excluded: it is the one 4xx that a
 *  wait genuinely fixes, and is classified as `rate_limit` instead. */
const NON_RETRYABLE_STATUSES = new Set([400, 401, 403, 404, 422]);

/** Parses a `retry-after` header (seconds, or an HTTP-date) into a millisecond
 *  delay. Returns null when absent or unparseable, so the caller can fall
 *  back to a fixed wait instead of retrying immediately or not at all. */
function retryAfterMs(headers: Headers | undefined): number | null {
  const raw = headers?.get("retry-after");
  if (!raw) return null;
  const seconds = Number(raw);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const whenMs = Date.parse(raw);
  return Number.isFinite(whenMs) ? Math.max(0, whenMs - Date.now()) : null;
}

/**
 * Maps a thrown Groq SDK error onto the normalized failure taxonomy. The
 * branch order matters and mirrors the policy this app has always used:
 * timeouts win over everything (they're the one failure a retry provably
 * cannot help), then permanent 4xxs, then rate limits, then anything else as
 * transient.
 */
function classifyError(err: unknown): ProviderFailure {
  const message = err instanceof Error ? err.message : String(err);

  // `AbortError` covers the caller-side AbortController path; the SDK's own
  // timeout surfaces as APIConnectionTimeoutError.
  if (err instanceof Groq.APIConnectionTimeoutError || (err instanceof Error && err.name === "AbortError")) {
    return { kind: "timeout", message };
  }

  const status = err instanceof Groq.APIError ? err.status : undefined;

  if (status !== undefined && NON_RETRYABLE_STATUSES.has(status)) {
    return { kind: "permanent", status, message };
  }

  if (err instanceof Groq.RateLimitError) {
    return { kind: "rate_limit", status, retryAfterMs: retryAfterMs(err.headers), message };
  }

  // 5xx, connection resets, a missing API key, anything unrecognized.
  return { kind: "transient", status, message };
}

let client: Groq | null = null;

function getClient(): Groq {
  if (!client) {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      throw new Error("Missing GROQ_API_KEY environment variable");
    }
    client = new Groq({
      apiKey,
      // The gateway's caller does its own single retry; SDK retries on top of
      // it would silently stack attempts past the route's 60s budget.
      maxRetries: 0
    });
  }
  return client;
}

export const groqProvider: AiProvider = {
  id: "groq",

  get model() {
    return resolveModel();
  },

  async complete(request: ProviderRequest): Promise<ProviderResult> {
    try {
      // Low temperature + tight top_p: lab manuals are structured JSON-mode
      // output, so determinism beats variety (uniqueness comes from the
      // prompt-level randomization in the generate route, not sampling).
      const completion = await getClient().chat.completions.create(
        {
          model: resolveModel(),
          messages: [{ role: "user", content: request.prompt }],
          temperature: request.temperature,
          top_p: 0.9,
          max_tokens: request.maxTokens,
          stream: false
        },
        { timeout: request.timeoutMs }
      );

      // Usage is best-effort: present on real Groq responses, absent in tests
      // and potentially absent on other providers, so every field is optional
      // and nothing downstream may depend on it.
      const usage = completion.usage
        ? {
            promptTokens: completion.usage.prompt_tokens,
            completionTokens: completion.usage.completion_tokens,
            totalTokens: completion.usage.total_tokens
          }
        : undefined;

      return { ok: true, content: completion.choices[0]?.message?.content ?? "", usage };
    } catch (err) {
      return { ok: false, failure: classifyError(err) };
    }
  }
};
