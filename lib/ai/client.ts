import Groq from "groq-sdk";
import { remainingMs, type Deadline } from "@/lib/deadline";

/**
 * Single shared AI client — Groq's API running Llama on their LPUs. All LLM
 * traffic goes through generateCompletion/generateParsed; routes never
 * construct their own client or talk to the provider directly.
 */

/** Override via AI_MODEL to use a different Groq-served model. */
export const AI_MODEL = process.env.AI_MODEL || "llama-3.3-70b-versatile";

/** Hard ceiling on any single completion call even if more of the route's
 *  budget remains — a call that hasn't returned by then won't. In practice
 *  the deadline below almost always binds first, since preflight has already
 *  spent part of the budget. */
const MAX_SINGLE_CALL_MS = 55_000;

/** Below this much remaining budget, a fresh (or retried) call has no
 *  realistic chance to finish — skip it instead of starting a doomed call. */
const MIN_VIABLE_CALL_MS = 10_000;

/** Reserved out of the remaining budget for parsing the response and
 *  serializing/writing the route's own JSON reply after the call returns. */
const RESPONSE_MARGIN_MS = 1_500;

/** Pause before retrying a transient (non-timeout) provider error. */
const PRE_RETRY_SLEEP_MS = 400;

/** Derives this attempt's per-call timeout from what's actually left on the
 *  clock, instead of a fixed constant. Returns null when there isn't enough
 *  budget left to bother — the caller should treat that as "out of time"
 *  rather than attempting (and inevitably losing) a race against the deadline. */
function callTimeoutFor(deadline: Deadline): number | null {
  const budget = remainingMs(deadline) - RESPONSE_MARGIN_MS;
  if (budget < MIN_VIABLE_CALL_MS) return null;
  return Math.min(budget, MAX_SINGLE_CALL_MS);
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
      // generateParsed does its own single retry; SDK retries on top of it
      // would silently stack attempts past the route's 60s budget.
      maxRetries: 0
    });
  }
  return client;
}

export type AiCallOptions = { temperature?: number; maxTokens?: number };

type AiResult = { ok: true; content: string } | { ok: false; timedOut: boolean };

/** Called at points where a stage boundary is worth recording; wired to
 *  lib/timing.ts's Timer.mark by callers, but kept as a plain callback type
 *  here so this module has no dependency on how (or whether) timing is logged. */
type TimingMark = (stage: string) => void;

export async function generateCompletion(
  prompt: string,
  opts: AiCallOptions | undefined,
  deadline: Deadline,
  onMark?: TimingMark
): Promise<AiResult> {
  // Providers intermittently shed load with instant 429/503 errors — retry
  // those once after a short pause. Timeouts are never retried, and every
  // attempt's timeout is derived from whatever's actually left on the clock
  // rather than a fixed value, so a retry here can never push the total past
  // the route's execution budget.
  for (let attempt = 0; attempt < 2; attempt++) {
    const callTimeout = callTimeoutFor(deadline);
    if (callTimeout === null) {
      return { ok: false, timedOut: true };
    }
    onMark?.("ai_request_start");
    try {
      // Low temperature + tight top_p: lab manuals are structured JSON-mode
      // output, so determinism beats variety (uniqueness comes from the
      // prompt-level randomization in the generate route, not sampling).
      const completion = await getClient().chat.completions.create(
        {
          model: AI_MODEL,
          messages: [{ role: "user", content: prompt }],
          temperature: opts?.temperature ?? 0.2,
          top_p: 0.9,
          max_tokens: opts?.maxTokens ?? 4096,
          stream: false
        },
        { timeout: callTimeout }
      );
      onMark?.("ai_response");
      return { ok: true, content: completion.choices[0]?.message?.content ?? "" };
    } catch (err) {
      onMark?.("ai_response");
      const timedOut =
        err instanceof Groq.APIConnectionTimeoutError ||
        (err instanceof Error && err.name === "AbortError");
      console.error("[LabDraft API] AI request failed:", err instanceof Error ? err.message : err);
      if (timedOut) return { ok: false, timedOut: true };
      if (attempt === 0) {
        // Only worth pausing-then-retrying if there's still enough budget
        // left afterward for another real attempt.
        if (remainingMs(deadline) - PRE_RETRY_SLEEP_MS < MIN_VIABLE_CALL_MS) {
          return { ok: false, timedOut: true };
        }
        await new Promise((r) => setTimeout(r, PRE_RETRY_SLEEP_MS));
      }
    }
  }
  return { ok: false, timedOut: false };
}

/**
 * Calls the model and parses/validates the response with `parse`. If the
 * model returns malformed output (parse returns null or throws), retries
 * once — a single retry materially improves success rates for JSON-mode
 * prompts. Every attempt (including this retry) is skipped once the shared
 * `deadline` no longer leaves enough budget for one to realistically finish,
 * so a malformed-output retry can never push the request past its execution
 * budget the way a fixed-attempt-count retry could.
 */
export async function generateParsed<T>(
  prompt: string,
  opts: AiCallOptions,
  parse: (content: string) => T | null,
  deadline: Deadline,
  onMark?: TimingMark
): Promise<{ ok: true; data: T } | { ok: false; timedOut: boolean }> {
  let timedOut = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (remainingMs(deadline) < MIN_VIABLE_CALL_MS + RESPONSE_MARGIN_MS) {
      // Not enough time left for another attempt to have a real chance —
      // stop here instead of racing (and losing to) the deadline.
      timedOut = true;
      break;
    }
    const result = await generateCompletion(prompt, opts, deadline, onMark);
    if (!result.ok) {
      timedOut = result.timedOut;
      if (timedOut) break;
      continue;
    }
    try {
      const parsed = parse(result.content);
      onMark?.("parsing");
      if (parsed !== null) return { ok: true, data: parsed };
    } catch {
      // Malformed model output — fall through to retry.
      onMark?.("parsing");
    }
    console.error("[LabDraft API] Malformed model output (attempt", attempt + 1, ")");
  }
  return { ok: false, timedOut };
}
