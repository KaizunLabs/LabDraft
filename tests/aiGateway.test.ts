import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * End-to-end coverage of the production AI Gateway: the real provider
 * implementations, the registry, failover, health/cooldown, and log safety.
 *
 * Deliberately exercises the REAL providers rather than fake ones — only the
 * transports are mocked (`groq-sdk` for Groq, global `fetch` for the three
 * HTTP providers). That way the normalized failure taxonomy, request shaping
 * and response parsing are all genuinely under test, not stubbed past.
 */

const actualGroq = await vi.importActual<typeof import("groq-sdk")>("groq-sdk");
const groqCreate = vi.fn();

vi.mock("groq-sdk", async () => {
  const real = await vi.importActual<typeof import("groq-sdk")>("groq-sdk");
  class MockGroq {
    chat = { completions: { create: groqCreate } };
  }
  // Copy the real error classes onto the mock so `instanceof` classification
  // is exercised against the same classes the rejections are built from.
  for (const [key, value] of Object.entries(real.default)) {
    (MockGroq as unknown as Record<string, unknown>)[key] = value;
  }
  return { default: MockGroq };
});

const ALL_KEYS = ["GROQ_API_KEY", "GEMINI_API_KEY", "OPENROUTER_API_KEY", "NVIDIA_API_KEY"] as const;

function setKeys(...enabled: (typeof ALL_KEYS)[number][]) {
  for (const key of ALL_KEYS) delete process.env[key];
  for (const key of enabled) process.env[key] = `test-${key.toLowerCase()}`;
}

/** OpenAI-shaped success body (OpenRouter + NVIDIA). */
function openAiBody(content: string) {
  return {
    choices: [{ message: { content } }],
    usage: { prompt_tokens: 7, completion_tokens: 8, total_tokens: 15 }
  };
}

/** Gemini-shaped success body. */
function geminiBody(content: string) {
  return {
    candidates: [{ content: { parts: [{ text: content }] } }],
    usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 4, totalTokenCount: 7 }
  };
}

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers }
  });
}

/** Routes the fetch mock by URL so each HTTP provider can be controlled
 *  independently within a single test. */
function mockFetchByHost(handlers: {
  gemini?: () => Response | Promise<Response> | never;
  openrouter?: () => Response | Promise<Response> | never;
  nvidia?: () => Response | Promise<Response> | never;
}) {
  const fetchMock = vi.fn(async (url: string | URL, _init?: RequestInit) => {
    const href = String(url);
    if (href.includes("generativelanguage.googleapis.com") && handlers.gemini) return handlers.gemini();
    if (href.includes("openrouter.ai") && handlers.openrouter) return handlers.openrouter();
    if (href.includes("integrate.api.nvidia.com") && handlers.nvidia) return handlers.nvidia();
    throw new Error(`unexpected fetch to ${href}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const baseRequest = { prompt: "hello world", temperature: 0.2, maxTokens: 128, timeoutMs: 30_000 };

beforeEach(async () => {
  groqCreate.mockReset();
  delete process.env.AI_ALLOW_PAID_MODELS;
  delete process.env.GROQ_MODEL;
  delete process.env.GEMINI_MODEL;
  delete process.env.OPENROUTER_MODEL;
  delete process.env.AI_MODEL;
  const { resetHealth } = await import("@/lib/ai/health");
  resetHealth();
  setKeys(...ALL_KEYS);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ─────────────────────────────────────────────────────────────────────────
describe("configuration", () => {
  it("uses only the approved free production chain", async () => {
    const { PROVIDER_PRIORITY } = await import("@/lib/ai/config");
    expect(PROVIDER_PRIORITY).toEqual(["groq", "gemini", "openrouter"]);
  });

  it("routes every task through the same Groq-first chain (no behaviour change yet)", async () => {
    const { TASK_ROUTING, TASK_TYPES, PROVIDER_PRIORITY } = await import("@/lib/ai/config");
    for (const task of TASK_TYPES) {
      expect(TASK_ROUTING[task], task).toEqual(PROVIDER_PRIORITY);
    }
  });

  it("uses the approved production model defaults", async () => {
    const { PROVIDERS } = await import("@/lib/ai/config");
    expect(PROVIDERS.groq.model()).toBe("openai/gpt-oss-120b");
    expect(PROVIDERS.gemini.model()).toBe("gemini-3.8-flash");
    expect(PROVIDERS.openrouter.model()).toBe("cohere/north-mini-code:free");
  });

  it("rejects a paid model override by default without exposing its value", async () => {
    const { PROVIDERS, rejectedModelOverrideEnvVar } = await import("@/lib/ai/config");
    process.env.AI_MODEL = "legacy-model";
    delete process.env.GROQ_MODEL;
    expect(PROVIDERS.groq.model()).toBe("openai/gpt-oss-120b");
    expect(rejectedModelOverrideEnvVar("groq")).toBe("AI_MODEL");
  });

  it("allows an explicit model override only when paid routing is opted in", async () => {
    const { PROVIDERS } = await import("@/lib/ai/config");
    process.env.AI_ALLOW_PAID_MODELS = "true";
    process.env.GROQ_MODEL = "operator-approved-model";
    expect(PROVIDERS.groq.model()).toBe("operator-approved-model");
  });

  it("does not enable paid routing for an unrecognized flag value", async () => {
    const { PROVIDERS } = await import("@/lib/ai/config");
    process.env.AI_ALLOW_PAID_MODELS = "perhaps";
    process.env.GROQ_MODEL = "operator-paid-model";
    expect(PROVIDERS.groq.model()).toBe("openai/gpt-oss-120b");
  });

  it("stores only the NAME of each API key variable, never a value", async () => {
    const { PROVIDERS } = await import("@/lib/ai/config");
    const serialized = JSON.stringify(PROVIDERS);
    expect(serialized).toContain("GROQ_API_KEY");
    expect(serialized).not.toContain("test-groq_api_key");
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe("registry", () => {
  it("self-registers all four providers", async () => {
    const { registeredProviderIds } = await import("@/lib/ai/registry");
    expect(registeredProviderIds()).toEqual(["groq", "gemini", "openrouter", "nvidia"]);
  });

  it("exposes the full metadata set for each provider", async () => {
    const { getProviderMetadata } = await import("@/lib/ai/registry");
    const groq = getProviderMetadata().find((m) => m.id === "groq")!;
    expect(groq).toMatchObject({
      id: "groq",
      displayName: "Groq",
      priority: 1,
      enabled: true,
      healthy: true,
      supportsJSON: true,
      supportsStreaming: true,
      supportsImages: false
    });
    expect(groq.maxTokens).toBeGreaterThan(0);
    expect(groq.defaultModel).toBeTruthy();
    expect(Array.isArray(groq.recommendedTasks)).toBe(true);
    const nvidia = getProviderMetadata().find((m) => m.id === "nvidia")!;
    expect(nvidia.productionEnabled).toBe(false);
    expect(nvidia.freeProductionApproved).toBe(false);
  });

  it("reports Gemini as the only image-capable provider", async () => {
    const { getProviderMetadata } = await import("@/lib/ai/registry");
    const imageCapable = getProviderMetadata().filter((m) => m.supportsImages).map((m) => m.id);
    expect(imageCapable).toEqual(["gemini"]);
  });

  it("excludes unconfigured providers from the chain", async () => {
    setKeys("GROQ_API_KEY");
    const { resolveChain } = await import("@/lib/ai/registry");
    expect(resolveChain().map((p) => p.id)).toEqual(["groq"]);
  });

  it("returns an empty chain when nothing is configured", async () => {
    setKeys();
    const { resolveChain } = await import("@/lib/ai/registry");
    expect(resolveChain()).toEqual([]);
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe("providers work independently", () => {
  it("Groq generates and reports usage", async () => {
    const { groqProvider } = await import("@/lib/ai/providers/groq");
    groqCreate.mockResolvedValueOnce({
      choices: [{ message: { content: "groq answer" } }],
      usage: { prompt_tokens: 1, completion_tokens: 2, total_tokens: 3 }
    });
    const result = await groqProvider.generate(baseRequest);
    expect(result).toEqual({
      ok: true,
      content: "groq answer",
      usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 }
    });
  });

  it("Gemini generates and reports usage", async () => {
    mockFetchByHost({ gemini: () => jsonResponse(geminiBody("gemini answer")) });
    const { geminiProvider } = await import("@/lib/ai/providers/gemini");
    const result = await geminiProvider.generate(baseRequest);
    expect(result).toEqual({
      ok: true,
      content: "gemini answer",
      usage: { promptTokens: 3, completionTokens: 4, totalTokens: 7 }
    });
  });

  it("Gemini concatenates multi-part responses instead of truncating", async () => {
    mockFetchByHost({
      gemini: () =>
        jsonResponse({ candidates: [{ content: { parts: [{ text: "part one " }, { text: "part two" }] } }] })
    });
    const { geminiProvider } = await import("@/lib/ai/providers/gemini");
    const result = await geminiProvider.generate(baseRequest);
    expect(result.ok && result.content).toBe("part one part two");
  });

  it("Gemini excludes thought-only parts from user-facing content", async () => {
    mockFetchByHost({
      gemini: () =>
        jsonResponse({
          candidates: [
            { content: { parts: [{ text: "internal reasoning", thought: true }, { text: '{"ok":true}' }] } }
          ]
        })
    });
    const { geminiProvider } = await import("@/lib/ai/providers/gemini");
    const result = await geminiProvider.generate(baseRequest);
    expect(result.ok && result.content).toBe('{"ok":true}');
  });

  it("Gemini 3.8 uses the documented generation config without deprecated sampling fields", async () => {
    const fetchMock = mockFetchByHost({ gemini: () => jsonResponse(geminiBody("ok")) });
    const { geminiProvider } = await import("@/lib/ai/providers/gemini");
    await geminiProvider.generate(baseRequest);
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    expect(body.generationConfig).toEqual({ maxOutputTokens: 128 });
  });

  it("Gemini sends the key as a header, never in the URL", async () => {
    const fetchMock = mockFetchByHost({ gemini: () => jsonResponse(geminiBody("ok")) });
    const { geminiProvider } = await import("@/lib/ai/providers/gemini");
    await geminiProvider.generate(baseRequest);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).not.toContain("key=");
    expect((init!.headers as Record<string, string>)["x-goog-api-key"]).toBeTruthy();
  });

  it("Gemini identifies a safety block as provider-specific policy", async () => {
    mockFetchByHost({ gemini: () => jsonResponse({ promptFeedback: { blockReason: "SAFETY" } }) });
    const { geminiProvider } = await import("@/lib/ai/providers/gemini");
    const result = await geminiProvider.generate(baseRequest);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failure.kind).toBe("policy");
  });

  it("Gemini identifies a safety finish reason as provider-specific policy", async () => {
    mockFetchByHost({ gemini: () => jsonResponse({ candidates: [{ finishReason: "SAFETY" }] }) });
    const { geminiProvider } = await import("@/lib/ai/providers/gemini");
    const result = await geminiProvider.generate(baseRequest);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failure.kind).toBe("policy");
  });

  it("OpenRouter generates and sends its attribution headers", async () => {
    const fetchMock = mockFetchByHost({ openrouter: () => jsonResponse(openAiBody("openrouter answer")) });
    const { openRouterProvider } = await import("@/lib/ai/providers/openrouter");
    const result = await openRouterProvider.generate(baseRequest);
    expect(result.ok && result.content).toBe("openrouter answer");
    const headers = fetchMock.mock.calls[0][1]!.headers as Record<string, string>;
    expect(headers["HTTP-Referer"]).toBeTruthy();
    expect(headers["X-Title"]).toBeTruthy();
    expect(headers.Authorization).toMatch(/^Bearer /);
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    expect(body.provider).toEqual({ allow_fallbacks: false });
  });

  it("NVIDIA generates via the shared OpenAI-compatible transport", async () => {
    const fetchMock = mockFetchByHost({ nvidia: () => jsonResponse(openAiBody("nvidia answer")) });
    const { nvidiaProvider } = await import("@/lib/ai/providers/nvidia");
    const result = await nvidiaProvider.generate(baseRequest);
    expect(result.ok && result.content).toBe("nvidia answer");
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    expect(body.messages).toEqual([{ role: "user", content: "hello world" }]);
    expect(body.max_tokens).toBe(128);
    expect(body.stream).toBe(false);
  });

  it("every provider exposes the same interface shape", async () => {
    const providers = await import("@/lib/ai/providers");
    for (const provider of Object.values(providers)) {
      expect(typeof provider.generate, provider.id).toBe("function");
      expect(typeof provider.healthCheck, provider.id).toBe("function");
      expect(typeof provider.isConfigured, provider.id).toBe("function");
      expect(typeof provider.supportsJSON, provider.id).toBe("function");
      expect(typeof provider.supportsStreaming, provider.id).toBe("function");
      expect(typeof provider.supportsImages, provider.id).toBe("function");
      expect(typeof provider.getModelInfo(), provider.id).toBe("object");
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe("failure classification", () => {
  it("maps HTTP statuses onto the failover-aware taxonomy", async () => {
    const { classifyHttpStatus } = await import("@/lib/ai/providers/base");
    expect(classifyHttpStatus(401)).toBe("auth");
    expect(classifyHttpStatus(403)).toBe("auth");
    expect(classifyHttpStatus(400)).toBe("permanent");
    expect(classifyHttpStatus(422)).toBe("permanent");
    expect(classifyHttpStatus(404)).toBe("unavailable");
    expect(classifyHttpStatus(410)).toBe("unavailable");
    expect(classifyHttpStatus(429)).toBe("rate_limit");
    expect(classifyHttpStatus(503)).toBe("unavailable");
    expect(classifyHttpStatus(500)).toBe("transient");
    expect(classifyHttpStatus(400, "model has been retired")).toBe("unavailable");
    expect(classifyHttpStatus(400, "content safety policy violation")).toBe("policy");
    expect(classifyHttpStatus(403, "request blocked by content filter")).toBe("policy");
    expect(classifyHttpStatus(422, "prompt blocked by moderation")).toBe("policy");
  });

  it("fails over on everything except a malformed request", async () => {
    const { shouldFailover } = await import("@/lib/ai/types");
    expect(shouldFailover("permanent")).toBe(false);
    for (const kind of ["timeout", "rate_limit", "auth", "unavailable", "transient", "policy"] as const) {
      expect(shouldFailover(kind), kind).toBe(true);
    }
  });

  it("only retries the same provider for transient errors", async () => {
    const { isRetryableSameProvider } = await import("@/lib/ai/types");
    expect(isRetryableSameProvider("rate_limit")).toBe(false);
    expect(isRetryableSameProvider("transient")).toBe(true);
    for (const kind of ["timeout", "rate_limit", "auth", "unavailable", "permanent", "policy"] as const) {
      expect(isRetryableSameProvider(kind), kind).toBe(false);
    }
  });

  it("reports a missing key as auth rather than throwing", async () => {
    setKeys("GROQ_API_KEY");
    const { geminiProvider } = await import("@/lib/ai/providers/gemini");
    const result = await geminiProvider.generate(baseRequest);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failure.kind).toBe("auth");
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe("automatic failover", () => {
  it("fails over after a provider-specific safety decision without cooling that provider", async () => {
    setKeys("GEMINI_API_KEY", "OPENROUTER_API_KEY");
    const fetchMock = mockFetchByHost({
      gemini: () => jsonResponse({ promptFeedback: { blockReason: "SAFETY" } }),
      openrouter: () => jsonResponse(openAiBody("from openrouter"))
    });
    const { generate } = await import("@/lib/ai/gateway");
    const { getHealth, isHealthy } = await import("@/lib/ai/health");
    const result = await generate(baseRequest, { attempt: 1 });
    expect(result.ok && result.content).toBe("from openrouter");
    expect(result.providerId).toBe("openrouter");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(isHealthy("gemini")).toBe(true);
    expect(getHealth("gemini").consecutiveFailures).toBe(0);
  });

  it("returns a distinct rejection when every eligible provider refuses the prompt", async () => {
    setKeys("GEMINI_API_KEY");
    const fetchMock = mockFetchByHost({
      gemini: () => jsonResponse({ promptFeedback: { blockReason: "SAFETY" } })
    });
    const { generateParsed } = await import("@/lib/ai/client");
    const result = await generateParsed(
      "harmless test prompt",
      {},
      (content) => content,
      Date.now() + 30_000
    );
    expect(result).toMatchObject({ ok: false, timedOut: false, rejected: true, exhausted: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("uses Groq when it succeeds and never touches another provider", async () => {
    const fetchMock = mockFetchByHost({});
    groqCreate.mockResolvedValueOnce({ choices: [{ message: { content: "from groq" } }] });
    const { generate } = await import("@/lib/ai/gateway");
    const result = await generate(baseRequest, { attempt: 1 });
    expect(result.ok && result.content).toBe("from groq");
    expect(result.providerId).toBe("groq");
    expect(result.fallbackCount).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("falls over to the next provider when Groq rate-limits", async () => {
    groqCreate.mockRejectedValueOnce(
      new actualGroq.default.RateLimitError(429, {}, "slow down", new Headers())
    );
    mockFetchByHost({ gemini: () => jsonResponse(geminiBody("from gemini")) });
    const { generate } = await import("@/lib/ai/gateway");
    const result = await generate(baseRequest, { attempt: 1 });
    expect(result.ok && result.content).toBe("from gemini");
    expect(result.providerId).toBe("gemini");
    expect(result.fallbackCount).toBe(1);
  });

  it("falls over on an auth failure — the strongest failover case", async () => {
    groqCreate.mockRejectedValueOnce(
      new actualGroq.default.AuthenticationError(401, {}, "bad key", new Headers())
    );
    mockFetchByHost({ gemini: () => jsonResponse(geminiBody("from gemini")) });
    const { generate } = await import("@/lib/ai/gateway");
    const result = await generate(baseRequest, { attempt: 1 });
    expect(result.providerId).toBe("gemini");
  });

  it("falls over on a timeout", async () => {
    groqCreate.mockRejectedValueOnce(new actualGroq.default.APIConnectionTimeoutError());
    mockFetchByHost({ gemini: () => jsonResponse(geminiBody("from gemini")) });
    const { generate } = await import("@/lib/ai/gateway");
    const result = await generate(baseRequest, { attempt: 1 });
    expect(result.providerId).toBe("gemini");
  });

  it("walks the whole chain down to the last provider", async () => {
    groqCreate.mockRejectedValueOnce(
      new actualGroq.default.InternalServerError(503, {}, "down", new Headers())
    );
    mockFetchByHost({
      gemini: () => jsonResponse({ error: "rate limited" }, 429),
      openrouter: () => jsonResponse(openAiBody("from openrouter"))
    });
    const { generate } = await import("@/lib/ai/gateway");
    const result = await generate(baseRequest, { attempt: 1 });
    expect(result.ok && result.content).toBe("from openrouter");
    expect(result.providerId).toBe("openrouter");
    expect(result.fallbackCount).toBe(2);
  });

  it("does NOT fail over on a malformed request", async () => {
    groqCreate.mockRejectedValueOnce(
      new actualGroq.default.BadRequestError(400, {}, "bad request", new Headers())
    );
    const fetchMock = mockFetchByHost({});
    const { generate } = await import("@/lib/ai/gateway");
    const result = await generate(baseRequest, { attempt: 1 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failure.kind).toBe("permanent");
    // A 400 would be rejected identically everywhere; trying more providers
    // would only multiply cost and latency for a guaranteed failure.
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("skips unconfigured providers entirely", async () => {
    setKeys("GROQ_API_KEY", "OPENROUTER_API_KEY");
    groqCreate.mockRejectedValueOnce(
      new actualGroq.default.InternalServerError(500, {}, "boom", new Headers())
    );
    const fetchMock = mockFetchByHost({ openrouter: () => jsonResponse(openAiBody("from openrouter")) });
    const { generate } = await import("@/lib/ai/gateway");
    const result = await generate(baseRequest, { attempt: 1 });
    expect(result.providerId).toBe("openrouter");
    // NVIDIA and Gemini have no key, so they were never called.
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not fail over when the remaining budget cannot fit another call", async () => {
    groqCreate.mockRejectedValueOnce(
      new actualGroq.default.InternalServerError(500, {}, "boom", new Headers())
    );
    const fetchMock = mockFetchByHost({});
    const { generate } = await import("@/lib/ai/gateway");
    // Deadline already effectively expired: another provider cannot finish.
    const result = await generate(baseRequest, { attempt: 1, deadline: Date.now() + 500 });
    expect(result.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe("missing API keys never crash the application", () => {
  it("returns a normalized failure when no provider is configured", async () => {
    setKeys();
    const { generate } = await import("@/lib/ai/gateway");
    const result = await generate(baseRequest, { attempt: 1 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failure.kind).toBe("unavailable");
    expect(result.providerId).toBe("none");
  });

  it("environment inspection reports availability without throwing", async () => {
    setKeys("GROQ_API_KEY");
    const { inspectAiEnvironment } = await import("@/lib/ai/env");
    const report = inspectAiEnvironment();
    expect(report.usable).toBe(true);
    expect(report.configuredCount).toBe(1);
    expect(report.missing).toContain("GEMINI_API_KEY");
  });

  it("startup validation does not throw even with zero providers", async () => {
    setKeys();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { register } = await import("@/instrumentation");
    await expect(register()).resolves.toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe("health monitoring", () => {
  it("tracks success and failure counters", async () => {
    const { recordSuccess, recordFailure, getHealth } = await import("@/lib/ai/health");
    recordSuccess("groq", 120);
    recordFailure("groq", "transient", 80);
    const health = getHealth("groq");
    expect(health.successCount).toBe(1);
    expect(health.failureCount).toBe(1);
    expect(health.consecutiveFailures).toBe(1);
    expect(health.lastLatencyMs).toBe(80);
    expect(health.lastSuccessAt).not.toBeNull();
  });

  it("opens the breaker after the configured consecutive failures", async () => {
    const { recordFailure, isHealthy } = await import("@/lib/ai/health");
    const { HEALTH_CONFIG } = await import("@/lib/ai/config");
    for (let i = 0; i < HEALTH_CONFIG.failureThreshold; i++) {
      recordFailure("gemini", "transient", 10);
    }
    expect(isHealthy("gemini")).toBe(false);
  });

  it("parks a rate-limited provider immediately", async () => {
    const { recordFailure, isHealthy } = await import("@/lib/ai/health");
    recordFailure("openrouter", "rate_limit", 10);
    expect(isHealthy("openrouter")).toBe(false);
  });

  it("parks authentication and model-unavailable failures immediately", async () => {
    const { recordFailure, isHealthy } = await import("@/lib/ai/health");
    recordFailure("gemini", "auth", 10);
    recordFailure("openrouter", "unavailable", 10);
    expect(isHealthy("gemini")).toBe(false);
    expect(isHealthy("openrouter")).toBe(false);
  });

  it("never opens the breaker for a malformed request", async () => {
    const { recordFailure, isHealthy } = await import("@/lib/ai/health");
    for (let i = 0; i < 10; i++) recordFailure("nvidia", "permanent", 5);
    expect(isHealthy("nvidia")).toBe(true);
  });

  it("never opens the breaker for prompt-specific policy refusals", async () => {
    const { recordFailure, isHealthy, getHealth } = await import("@/lib/ai/health");
    for (let i = 0; i < 10; i++) recordFailure("gemini", "policy", 5);
    expect(isHealthy("gemini")).toBe(true);
    expect(getHealth("gemini").consecutiveFailures).toBe(0);
  });

  it("recovers automatically once the cooldown elapses", async () => {
    vi.useFakeTimers();
    try {
      const { recordFailure, isHealthy } = await import("@/lib/ai/health");
      const { HEALTH_CONFIG } = await import("@/lib/ai/config");
      recordFailure("gemini", "rate_limit", 10);
      expect(isHealthy("gemini")).toBe(false);
      vi.advanceTimersByTime(HEALTH_CONFIG.rateLimitCooldownMs + 1_000);
      expect(isHealthy("gemini")).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a success closes the breaker immediately", async () => {
    const { recordFailure, recordSuccess, isHealthy } = await import("@/lib/ai/health");
    recordFailure("gemini", "rate_limit", 10);
    expect(isHealthy("gemini")).toBe(false);
    recordSuccess("gemini", 50);
    expect(isHealthy("gemini")).toBe(true);
  });

  it("removes an unhealthy provider from the chain", async () => {
    const { recordFailure } = await import("@/lib/ai/health");
    const { resolveChain } = await import("@/lib/ai/registry");
    recordFailure("groq", "rate_limit", 10);
    expect(resolveChain().map((p) => p.id)).not.toContain("groq");
  });

  it("returns an empty chain when every production provider is cooling down", async () => {
    const { recordFailure } = await import("@/lib/ai/health");
    const { resolveChain } = await import("@/lib/ai/registry");
    for (const id of ["groq", "gemini", "openrouter"] as const) {
      recordFailure(id, "rate_limit", 10);
    }
    expect(resolveChain()).toEqual([]);
  });

  it("healthCheck() probes a provider without throwing", async () => {
    groqCreate.mockResolvedValueOnce({ choices: [{ message: { content: "pong" } }] });
    const { groqProvider } = await import("@/lib/ai/providers/groq");
    const result = await groqProvider.healthCheck();
    expect(result.healthy).toBe(true);
    expect(typeof result.latencyMs).toBe("number");
  });

  it("healthCheck() reports unconfigured providers as unhealthy", async () => {
    setKeys("GROQ_API_KEY");
    const { nvidiaProvider } = await import("@/lib/ai/providers/nvidia");
    const result = await nvidiaProvider.healthCheck();
    expect(result.healthy).toBe(false);
    expect(result.error).toBe("not configured");
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe("logging", () => {
  it("identifies the provider, model, latency, request id and token estimate", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    groqCreate.mockResolvedValueOnce({
      choices: [{ message: { content: "ok" } }],
      usage: { prompt_tokens: 5, completion_tokens: 6, total_tokens: 11 }
    });
    const { generate } = await import("@/lib/ai/gateway");
    await generate(baseRequest, { attempt: 1, requestId: "req123", task: "programming-lab" });
    const line = log.mock.calls.map((c) => String(c[0])).find((l) => l.includes("status=ok"))!;
    expect(line).toContain("req=req123");
    expect(line).toContain("task=programming-lab");
    expect(line).toContain("provider=groq");
    expect(line).toContain("model=");
    expect(line).toMatch(/latency=\d+ms/);
    expect(line).toContain("fallback=0");
    expect(line).toMatch(/est_tokens=\d+/);
    expect(line).toContain("tokens_total=11");
  });

  it("records the fallback index on the provider that finally answered", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    groqCreate.mockRejectedValueOnce(
      new actualGroq.default.RateLimitError(429, {}, "slow", new Headers())
    );
    mockFetchByHost({ gemini: () => jsonResponse(geminiBody("ok")) });
    const { generate } = await import("@/lib/ai/gateway");
    await generate(baseRequest, { attempt: 1 });
    const okLine = log.mock.calls.map((c) => String(c[0])).find((l) => l.includes("status=ok"))!;
    expect(okLine).toContain("provider=gemini");
    expect(okLine).toContain("fallback=1");
  });

  it("uses ONE request id across parse-retries and failover hops", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    // Two model calls: the first parses badly (forcing generateParsed to
    // retry), the second succeeds. Both must carry the same req= id, or a
    // multi-provider failure cannot be reconstructed from the logs.
    //
    // Malformed output now cools the offending provider, so the retry lands
    // on the NEXT provider — which makes this a stronger check than before:
    // the id has to survive a failover hop, not just a same-provider retry.
    groqCreate.mockResolvedValue({ choices: [{ message: { content: "not json" } }] });
    mockFetchByHost({ gemini: () => jsonResponse(geminiBody('{"ok":true}')) });
    const { generateParsed } = await import("@/lib/ai/client");
    await generateParsed(
      "prompt",
      {},
      (content) => (content.startsWith("{") ? JSON.parse(content) : null),
      Date.now() + 40_000
    );
    const ids = log.mock.calls
      .map((c) => String(c[0]))
      .filter((l) => l.includes("[LabDraft AI] req="))
      .map((l) => /req=(\w+)/.exec(l)?.[1]);
    expect(ids.length).toBeGreaterThanOrEqual(2);
    expect(new Set(ids).size).toBe(1);
  });

  it("never logs the prompt", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    groqCreate.mockResolvedValueOnce({ choices: [{ message: { content: "ok" } }] });
    const { generate } = await import("@/lib/ai/gateway");
    await generate(
      { ...baseRequest, prompt: "SECRET_PROMPT_SENTINEL do not log me" },
      { attempt: 1 }
    );
    const all = log.mock.calls.map((c) => String(c[0])).join("\n");
    expect(all).not.toContain("SECRET_PROMPT_SENTINEL");
  });

  it("redacts credentials that upstream errors echo back", async () => {
    const { sanitizeMessage } = await import("@/lib/ai/providers/base");
    expect(sanitizeMessage("Authorization: Bearer gsk_abcdef1234567890")).not.toContain("abcdef");
    expect(sanitizeMessage("GET /v1?key=AIzaSyABCDEFGH12345")).not.toContain("AIzaSy");
    expect(sanitizeMessage("token sk-or-v1-9f8e7d6c5b4a3210")).toContain("[redacted]");
    expect(sanitizeMessage("nvapi-abcdefgh12345678")).toContain("[redacted]");
  });

  it("collapses multi-line upstream messages to one line", async () => {
    const { sanitizeMessage } = await import("@/lib/ai/providers/base");
    expect(sanitizeMessage("line one\nline two\n\tindented")).toBe("line one line two indented");
  });
});


describe("request-scoped output rejection", () => {
  it("fails over after schema rejection without cooling a healthy provider for another prompt", async () => {
    setKeys("GROQ_API_KEY", "OPENROUTER_API_KEY");
    groqCreate.mockResolvedValueOnce(openAiBody('{"wrong":"shape"}')).mockResolvedValueOnce(openAiBody('{"aim":"next prompt"}'));
    mockFetchByHost({ openrouter: () => jsonResponse(openAiBody('{"aim":"fallback"}')) });
    const { generateParsed } = await import("@/lib/ai/client");
    const { isHealthy } = await import("@/lib/ai/health");
    const parse = (content: string) => { const value = JSON.parse(content) as { aim?: string }; return value.aim ? value : null; };
    expect(await generateParsed("first", {}, parse, Date.now() + 30_000)).toMatchObject({ ok: true, data: { aim: "fallback" } });
    expect(isHealthy("groq")).toBe(true);
    expect(await generateParsed("second", {}, parse, Date.now() + 30_000)).toMatchObject({ ok: true, data: { aim: "next prompt" } });
    expect(groqCreate).toHaveBeenCalledTimes(2);
  });
  it("still cools syntactically malformed JSON", async () => {
    setKeys("GROQ_API_KEY", "OPENROUTER_API_KEY");
    groqCreate.mockResolvedValueOnce(openAiBody("{"));
    mockFetchByHost({ openrouter: () => jsonResponse(openAiBody('{"aim":"fallback"}')) });
    const { generateParsed } = await import("@/lib/ai/client");
    const { isHealthy } = await import("@/lib/ai/health");
    expect(await generateParsed("first", {}, JSON.parse, Date.now() + 30_000)).toMatchObject({ ok: true });
    expect(isHealthy("groq")).toBe(false);
  });
});
