import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Locks down the Phase 0.1 AI Gateway abstraction: provider routing, the
 * normalized failure taxonomy, token-usage reporting, and the invariant that
 * a provider performs exactly one call and never retries internally.
 *
 * Mocks `groq-sdk` the same way tests/aiClientRetry.test.ts does — the real
 * error classes are kept (so `instanceof` classification is exercised for
 * real) while the network call is replaced with a controllable mock.
 */

const actual = await vi.importActual<typeof import("groq-sdk")>("groq-sdk");
const create = vi.fn();

vi.mock("groq-sdk", async () => {
  const real = await vi.importActual<typeof import("groq-sdk")>("groq-sdk");
  class MockGroq {
    chat = { completions: { create } };
  }
  for (const [key, value] of Object.entries(real.default)) {
    (MockGroq as unknown as Record<string, unknown>)[key] = value;
  }
  return { default: MockGroq };
});

process.env.GROQ_API_KEY = "test-key";

const baseRequest = { prompt: "p", temperature: 0.2, maxTokens: 100, timeoutMs: 30_000 };

describe("gateway routing", () => {
  it("registers groq and routes to it", async () => {
    const { registeredProviderIds, route } = await import("@/lib/ai/gateway");
    expect(registeredProviderIds()).toEqual(["groq"]);
    expect(route().id).toBe("groq");
  });

  it("exposes the resolved model, defaulting when AI_MODEL is unset", async () => {
    const { route } = await import("@/lib/ai/gateway");
    expect(route().model).toBe(process.env.AI_MODEL || "llama-3.3-70b-versatile");
  });
});

describe("groq provider — normalized failures", () => {
  beforeEach(() => create.mockReset());

  it("returns content and token usage on success", async () => {
    const { groqProvider } = await import("@/lib/ai/providers/groq");
    create.mockResolvedValueOnce({
      choices: [{ message: { content: "hello" } }],
      usage: { prompt_tokens: 11, completion_tokens: 22, total_tokens: 33 }
    });
    const result = await groqProvider.complete(baseRequest);
    expect(result).toEqual({
      ok: true,
      content: "hello",
      usage: { promptTokens: 11, completionTokens: 22, totalTokens: 33 }
    });
  });

  it("omits usage entirely when the provider reports none", async () => {
    const { groqProvider } = await import("@/lib/ai/providers/groq");
    create.mockResolvedValueOnce({ choices: [{ message: { content: "hi" } }] });
    const result = await groqProvider.complete(baseRequest);
    expect(result).toEqual({ ok: true, content: "hi", usage: undefined });
  });

  it("classifies a timeout", async () => {
    const { groqProvider } = await import("@/lib/ai/providers/groq");
    create.mockRejectedValueOnce(new actual.default.APIConnectionTimeoutError());
    const result = await groqProvider.complete(baseRequest);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failure.kind).toBe("timeout");
  });

  it("classifies non-retryable 4xx as permanent", async () => {
    const { groqProvider } = await import("@/lib/ai/providers/groq");
    const permanentErrors = [
      new actual.default.BadRequestError(400, {}, "nope", new Headers()),
      new actual.default.AuthenticationError(401, {}, "nope", new Headers()),
      new actual.default.PermissionDeniedError(403, {}, "nope", new Headers()),
      new actual.default.NotFoundError(404, {}, "nope", new Headers()),
      new actual.default.UnprocessableEntityError(422, {}, "nope", new Headers())
    ];
    for (const error of permanentErrors) {
      create.mockReset();
      create.mockRejectedValueOnce(error);
      const result = await groqProvider.complete(baseRequest);
      expect(result.ok, `status ${error.status}`).toBe(false);
      if (!result.ok) {
        expect(result.failure.kind, `status ${error.status}`).toBe("permanent");
        expect(result.failure.status, `status ${error.status}`).toBe(error.status);
      }
    }
  });

  it("classifies 429 as rate_limit and surfaces retry-after in ms", async () => {
    const { groqProvider } = await import("@/lib/ai/providers/groq");
    create.mockRejectedValueOnce(
      new actual.default.RateLimitError(429, {}, "slow down", new Headers({ "retry-after": "2" }))
    );
    const result = await groqProvider.complete(baseRequest);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failure.kind).toBe("rate_limit");
      expect(result.failure.retryAfterMs).toBe(2000);
    }
  });

  it("reports a null retry-after when the provider sent no header", async () => {
    const { groqProvider } = await import("@/lib/ai/providers/groq");
    create.mockRejectedValueOnce(new actual.default.RateLimitError(429, {}, "slow", new Headers()));
    const result = await groqProvider.complete(baseRequest);
    if (!result.ok) expect(result.failure.retryAfterMs).toBeNull();
  });

  it("classifies 5xx as transient", async () => {
    const { groqProvider } = await import("@/lib/ai/providers/groq");
    create.mockRejectedValueOnce(new actual.default.InternalServerError(500, {}, "boom", new Headers()));
    const result = await groqProvider.complete(baseRequest);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failure.kind).toBe("transient");
  });

  it("never throws — a raw non-SDK error still comes back normalized", async () => {
    const { groqProvider } = await import("@/lib/ai/providers/groq");
    create.mockRejectedValueOnce(new Error("socket hang up"));
    const result = await groqProvider.complete(baseRequest);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failure.kind).toBe("transient");
  });

  it("performs exactly one call and never retries internally", async () => {
    const { groqProvider } = await import("@/lib/ai/providers/groq");
    create.mockRejectedValueOnce(new actual.default.InternalServerError(500, {}, "boom", new Headers()));
    await groqProvider.complete(baseRequest);
    // Retry policy belongs to lib/ai/client.ts. A provider retrying on its own
    // would silently stack attempts past the route's execution budget.
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("passes the caller's resolved parameters straight through to the SDK", async () => {
    const { groqProvider } = await import("@/lib/ai/providers/groq");
    create.mockResolvedValueOnce({ choices: [{ message: { content: "" } }] });
    await groqProvider.complete({ prompt: "the prompt", temperature: 0.7, maxTokens: 512, timeoutMs: 1234 });
    const [body, options] = create.mock.calls[0];
    expect(body.messages).toEqual([{ role: "user", content: "the prompt" }]);
    expect(body.temperature).toBe(0.7);
    expect(body.max_tokens).toBe(512);
    expect(body.stream).toBe(false);
    expect(options.timeout).toBe(1234);
  });
});

describe("gateway structured logging", () => {
  beforeEach(() => create.mockReset());

  it("logs provider, model, latency, attempt and token usage on success", async () => {
    const { complete } = await import("@/lib/ai/gateway");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    create.mockResolvedValueOnce({
      choices: [{ message: { content: "ok" } }],
      usage: { prompt_tokens: 5, completion_tokens: 6, total_tokens: 11 }
    });
    await complete(baseRequest, { attempt: 1 });
    const line = log.mock.calls[0][0] as string;
    log.mockRestore();
    expect(line).toContain("provider=groq");
    expect(line).toContain("model=");
    expect(line).toContain("status=ok");
    expect(line).toContain("attempt=1");
    expect(line).toMatch(/latency=\d+ms/);
    expect(line).toContain("tokens_prompt=5");
    expect(line).toContain("tokens_completion=6");
    expect(line).toContain("tokens_total=11");
  });

  it("logs the failure kind and http status on error", async () => {
    const { complete } = await import("@/lib/ai/gateway");
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    create.mockRejectedValueOnce(new actual.default.RateLimitError(429, {}, "slow down", new Headers()));
    await complete(baseRequest, { attempt: 2 });
    const line = err.mock.calls[0][0] as string;
    err.mockRestore();
    expect(line).toContain("status=error");
    expect(line).toContain("kind=rate_limit");
    expect(line).toContain("http=429");
    expect(line).toContain("attempt=2");
  });

  it("collapses multi-line upstream messages into one log line", async () => {
    const { complete } = await import("@/lib/ai/gateway");
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    create.mockRejectedValueOnce(new Error("line one\nline two\n\tindented"));
    await complete(baseRequest, { attempt: 1 });
    const line = err.mock.calls[0][0] as string;
    err.mockRestore();
    expect(line).not.toContain("\n");
    expect(line).toContain("line one line two indented");
  });
});
