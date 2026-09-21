import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Exercises generateCompletion's retry policy (lib/ai/client.ts) against a
 * mocked Groq client — the module's real error classes are kept (so
 * `instanceof Groq.RateLimitError` etc. still holds) but the network call
 * itself (`chat.completions.create`) is replaced with a controllable mock,
 * so these run instantly and deterministically instead of hitting Groq.
 */

const actual = await vi.importActual<typeof import("groq-sdk")>("groq-sdk");
const create = vi.fn();

vi.mock("groq-sdk", async () => {
  const real = await vi.importActual<typeof import("groq-sdk")>("groq-sdk");
  class MockGroq {
    chat = { completions: { create } };
  }
  // Copy every static error class (APIError, RateLimitError, ...) onto the
  // mock so lib/ai/client.ts's `err instanceof Groq.RateLimitError` checks
  // test against the SAME classes the mocked rejections are constructed from.
  for (const [key, value] of Object.entries(real.default)) {
    (MockGroq as unknown as Record<string, unknown>)[key] = value;
  }
  return { default: MockGroq };
});

process.env.GROQ_API_KEY = "test-key";

function deadlineIn(ms: number): number {
  return Date.now() + ms;
}

describe("generateCompletion retry policy", () => {
  beforeEach(async () => {
    create.mockReset();
    vi.useRealTimers();
    const { resetHealth } = await import("@/lib/ai/health");
    resetHealth();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("succeeds on the first try with no retry", async () => {
    const { generateCompletion } = await import("@/lib/ai/client");
    create.mockResolvedValueOnce({ choices: [{ message: { content: "ok" } }] });
    const result = await generateCompletion("prompt", {}, deadlineIn(30_000));
    expect(result).toMatchObject({ ok: true, content: "ok" });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("fails fast on a non-retryable 4xx without a second call", async () => {
    const { generateCompletion } = await import("@/lib/ai/client");
    create.mockRejectedValueOnce(new actual.default.BadRequestError(400, {}, "bad request", new Headers()));
    const start = Date.now();
    const result = await generateCompletion("prompt", {}, deadlineIn(30_000));
    expect(result).toMatchObject({ ok: false, timedOut: false });
    expect(create).toHaveBeenCalledTimes(1);
    // No retry means no backoff pause either.
    expect(Date.now() - start).toBeLessThan(200);
  });

  it("retries once on a generic 5xx after the short transient pause", async () => {
    const { generateCompletion } = await import("@/lib/ai/client");
    create
      .mockRejectedValueOnce(new actual.default.InternalServerError(500, {}, "boom", new Headers()))
      .mockResolvedValueOnce({ choices: [{ message: { content: "recovered" } }] });
    const result = await generateCompletion("prompt", {}, deadlineIn(30_000));
    expect(result).toMatchObject({ ok: true, content: "recovered" });
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("does not retry a rate-limited free tier in the same request", async () => {
    const { generateCompletion } = await import("@/lib/ai/client");
    create
      .mockRejectedValueOnce(new actual.default.RateLimitError(429, {}, "rate limited", new Headers()))
      .mockResolvedValueOnce({ choices: [{ message: { content: "recovered" } }] });
    const result = await generateCompletion("prompt", {}, deadlineIn(30_000));
    expect(result).toMatchObject({ ok: false, timedOut: false, exhausted: true });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("parks a Retry-After 429 instead of calling the same provider again", async () => {
    const { generateCompletion } = await import("@/lib/ai/client");
    const headers = new Headers({ "retry-after": "1" });
    create
      .mockRejectedValueOnce(new actual.default.RateLimitError(429, {}, "rate limited", headers))
      .mockResolvedValueOnce({ choices: [{ message: { content: "recovered" } }] });
    const result = await generateCompletion("prompt", {}, deadlineIn(30_000));
    expect(result).toMatchObject({ ok: false, timedOut: false, exhausted: true });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("does not retry a timeout", async () => {
    const { generateCompletion } = await import("@/lib/ai/client");
    create.mockRejectedValueOnce(new actual.default.APIConnectionTimeoutError());
    const result = await generateCompletion("prompt", {}, deadlineIn(30_000));
    expect(result).toMatchObject({ ok: false, timedOut: true });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("fails promptly on a rate limit even when little budget remains", async () => {
    const { generateCompletion } = await import("@/lib/ai/client");
    create.mockRejectedValueOnce(new actual.default.RateLimitError(429, {}, "rate limited", new Headers()));
    // Enough for exactly one attempt, not enough left afterward for the
    // rate-limit backoff plus a second real attempt.
    const result = await generateCompletion("prompt", {}, deadlineIn(12_000));
    expect(result).toMatchObject({ ok: false, timedOut: false, exhausted: true });
    expect(create).toHaveBeenCalledTimes(1);
  });
});
