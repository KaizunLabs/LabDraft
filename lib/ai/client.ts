import OpenAI from "openai";

/**
 * Single shared AI client — NVIDIA's OpenAI-compatible endpoint running
 * DeepSeek. All LLM traffic goes through generateCompletion/generateParsed;
 * routes never construct their own client or talk to the provider directly.
 */

/** deepseek-v4-flash by default: measured 0.85s for a small completion vs
 *  deepseek-v4-pro hanging 90s+ in NVIDIA's shared queue (2026-07) — pro
 *  cannot finish inside the routes' 60s maxDuration. Override via AI_MODEL
 *  if the queue situation improves. */
export const AI_MODEL = process.env.AI_MODEL || "deepseek-ai/deepseek-v4-flash";

/** Per-request ceiling. DeepSeek on NVIDIA is much slower than Groq's LPUs
 *  were; routes export maxDuration = 60, so this must stay under that with
 *  headroom for response handling. */
export const AI_TIMEOUT_MS = 55_000;

let client: OpenAI | null = null;

function getClient(): OpenAI {
  if (!client) {
    const apiKey = process.env.NVIDIA_API_KEY;
    if (!apiKey) {
      throw new Error("Missing NVIDIA_API_KEY environment variable");
    }
    client = new OpenAI({
      baseURL: "https://integrate.api.nvidia.com/v1",
      apiKey,
      // generateParsed does its own single retry; SDK retries on top of it
      // would silently stack attempts past the route's 60s budget.
      maxRetries: 0
    });
  }
  return client;
}

export type AiCallOptions = { temperature?: number; maxTokens?: number };

type AiResult = { ok: true; content: string } | { ok: false; timedOut: boolean };

export async function generateCompletion(prompt: string, opts?: AiCallOptions): Promise<AiResult> {
  // NVIDIA's shared endpoint intermittently sheds load with instant
  // "503 ResourceExhausted" errors — retry those once after a short pause.
  // Timeouts are never retried: a second 45s attempt can't fit in the
  // route's 60s budget.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const completion = await getClient().chat.completions.create(
        {
          model: AI_MODEL,
          messages: [{ role: "user", content: prompt }],
          temperature: opts?.temperature ?? 0.4,
          top_p: 0.95,
          max_tokens: opts?.maxTokens ?? 16384,
          stream: false,
          // NVIDIA extension: suppress DeepSeek reasoning traces in the output.
          chat_template_kwargs: { thinking: false }
        } as OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming,
        { timeout: AI_TIMEOUT_MS }
      );
      return { ok: true, content: completion.choices[0]?.message?.content ?? "" };
    } catch (err) {
      const timedOut =
        err instanceof OpenAI.APIConnectionTimeoutError ||
        (err instanceof Error && err.name === "AbortError");
      console.error("[LabDraft API] AI request failed:", err instanceof Error ? err.message : err);
      if (timedOut) return { ok: false, timedOut: true };
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }
  return { ok: false, timedOut: false };
}

/**
 * Calls the model and parses/validates the response with `parse`. If the
 * model returns malformed output (parse returns null or throws), retries
 * once — a single retry materially improves success rates for JSON-mode
 * prompts. Timeouts are not retried; the route's 60s budget can't fit two
 * full attempts.
 */
export async function generateParsed<T>(
  prompt: string,
  opts: AiCallOptions,
  parse: (content: string) => T | null
): Promise<{ ok: true; data: T } | { ok: false; timedOut: boolean }> {
  let timedOut = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await generateCompletion(prompt, opts);
    if (!result.ok) {
      timedOut = result.timedOut;
      if (timedOut) break;
      continue;
    }
    try {
      const parsed = parse(result.content);
      if (parsed !== null) return { ok: true, data: parsed };
    } catch {
      // Malformed model output — fall through to retry.
    }
    console.error("[LabDraft API] Malformed model output (attempt", attempt + 1, ")");
  }
  return { ok: false, timedOut };
}
