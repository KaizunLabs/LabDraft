import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Covers the load-resilience behaviour added to fix the "manual comes out
 * truncated" failure: circuit breaking, per-provider fast-fail, malformed
 * -output cooling, bulk distribution, and the graceful all-down state.
 *
 * Transports are mocked (groq-sdk + global fetch) but the real providers,
 * registry, health tracker and gateway are exercised end to end.
 */

const actualGroq = await vi.importActual<typeof import("groq-sdk")>("groq-sdk");
const groqCreate = vi.fn();

vi.mock("groq-sdk", async () => {
  const real = await vi.importActual<typeof import("groq-sdk")>("groq-sdk");
  class MockGroq {
    chat = { completions: { create: groqCreate } };
  }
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

function openAiBody(content: string) {
  return { choices: [{ message: { content } }] };
}
function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

/** Records which provider each request went to, so distribution is observable. */
function trackingFetch(handler?: (host: string) => Response) {
  const hits: string[] = [];
  const fetchMock = vi.fn(async (url: string | URL) => {
    const href = String(url);
    const host = href.includes("generativelanguage")
      ? "gemini"
      : href.includes("openrouter")
        ? "openrouter"
        : "nvidia";
    hits.push(host);
    return handler ? handler(host) : jsonResponse(openAiBody(`from ${host}`));
  });
  vi.stubGlobal("fetch", fetchMock);
  return { hits, fetchMock };
}

const baseRequest = { prompt: "hi", temperature: 0.2, maxTokens: 64, timeoutMs: 40_000 };

beforeEach(async () => {
  groqCreate.mockReset();
  const { resetHealth } = await import("@/lib/ai/health");
  resetHealth();
  setKeys(...ALL_KEYS);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

// ─────────────────────────────────────────────────────────────────────────
describe("circuit breaker: a cooling provider is skipped entirely", () => {
  it("does not call a provider that is cooling", async () => {
    const { recordFailure } = await import("@/lib/ai/health");
    // Park Groq exactly as a real 429 would.
    recordFailure("groq", "rate_limit", 10, { message: "rate limited", retryAfterMs: null });

    const { hits } = trackingFetch();
    const { generate } = await import("@/lib/ai/gateway");
    const result = await generate(baseRequest, { attempt: 1 });

    // The whole point: no time is wasted re-hitting a provider already known
    // to be down this cycle.
    expect(groqCreate).not.toHaveBeenCalled();
    expect(result.providerId).toBe("gemini");
    expect(hits[0]).toBe("gemini");
  });

  it("parks a daily-quota 429 far longer than a burst 429", async () => {
    const { recordFailure, getHealth, resetHealth } = await import("@/lib/ai/health");
    const { HEALTH_CONFIG } = await import("@/lib/ai/config");

    recordFailure("groq", "rate_limit", 10, { message: "Rate limit reached", retryAfterMs: null });
    const burst = getHealth("groq").cooldownUntil! - Date.now();

    resetHealth();
    recordFailure("groq", "rate_limit", 10, {
      message: "Rate limit reached ... on tokens per day (TPD): Limit 100000, Used 97248",
      retryAfterMs: null
    });
    const quota = getHealth("groq").cooldownUntil! - Date.now();

    // An exhausted free tier is gone for hours; parking it for 30s meant
    // paying its latency again on every following request.
    expect(quota).toBeGreaterThan(burst * 5);
    expect(quota).toBeGreaterThanOrEqual(HEALTH_CONFIG.quotaCooldownMs - 1_000);
  });

  it("recognizes a standalone TPD marker as daily quota exhaustion", async () => {
    const { recordFailure, getHealth, resetHealth } = await import("@/lib/ai/health");
    const { HEALTH_CONFIG } = await import("@/lib/ai/config");
    resetHealth();
    recordFailure("groq", "rate_limit", 10, { message: "TPD limit reached", retryAfterMs: null });
    expect(getHealth("groq").cooldownUntil! - Date.now()).toBeGreaterThanOrEqual(
      HEALTH_CONFIG.quotaCooldownMs - 1_000
    );
  });

  it("recovers automatically once the cooldown lapses", async () => {
    vi.useFakeTimers();
    const { recordFailure, isHealthy } = await import("@/lib/ai/health");
    const { HEALTH_CONFIG } = await import("@/lib/ai/config");
    recordFailure("groq", "rate_limit", 10, { message: "burst", retryAfterMs: null });
    expect(isHealthy("groq")).toBe(false);
    vi.advanceTimersByTime(HEALTH_CONFIG.rateLimitCooldownMs + 1_000);
    expect(isHealthy("groq")).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe("per-provider timeout: fail fast without blowing the request budget", () => {
  it("caps each attempt well below the whole request budget", async () => {
    const { PROVIDERS, TIMEOUT_CONFIG } = await import("@/lib/ai/config");
    // The bug was that provider #1 got min(requestTimeout, wholeBudget) and
    // consumed the deadline before the chain could reach the others.
    for (const id of ["groq", "gemini", "openrouter", "nvidia"] as const) {
      const leash = PROVIDERS[id].attemptTimeoutMs ?? TIMEOUT_CONFIG.providerAttemptMs;
      expect(leash, id).toBeLessThan(TIMEOUT_CONFIG.maxSingleCallMs / 2);
    }
  });

  it("hands each provider its own short leash, not the full remaining budget", async () => {
    const timeouts: number[] = [];
    groqCreate.mockImplementationOnce(async (_body: unknown, opts: { timeout: number }) => {
      timeouts.push(opts.timeout);
      throw new actualGroq.default.InternalServerError(503, {}, "down", new Headers());
    });
    trackingFetch();
    const { generate } = await import("@/lib/ai/gateway");
    const { PROVIDERS } = await import("@/lib/ai/config");

    await generate({ ...baseRequest, timeoutMs: 50_000 }, { attempt: 1, deadline: Date.now() + 50_000 });

    expect(timeouts[0]).toBeLessThanOrEqual(PROVIDERS.groq.attemptTimeoutMs!);
    expect(timeouts[0]).toBeLessThan(50_000);
  });

  it("still fails over on a budget too small for a first attempt", async () => {
    groqCreate.mockRejectedValueOnce(
      new actualGroq.default.InternalServerError(503, {}, "down", new Headers())
    );
    const { hits } = trackingFetch();
    const { generate } = await import("@/lib/ai/gateway");
    // ~8s left: below the old 10s failover gate that produced
    // "insufficient budget remaining to fail over", above the new 4s one.
    const result = await generate(baseRequest, { attempt: 1, deadline: Date.now() + 8_000 });
    expect(hits.length).toBeGreaterThan(0);
    expect(result.ok).toBe(true);
  });

  it("marks a hung provider cooling immediately rather than after N failures", async () => {
    const { recordFailure, isHealthy } = await import("@/lib/ai/health");
    recordFailure("openrouter", "timeout", 15_000);
    expect(isHealthy("openrouter")).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe("malformed output cools the provider and fails over", () => {
  it("cools a provider after repeated unparseable output", async () => {
    const { recordMalformedOutput, isHealthy } = await import("@/lib/ai/health");
    const { HEALTH_CONFIG } = await import("@/lib/ai/config");
    for (let i = 0; i < HEALTH_CONFIG.malformedThreshold; i++) {
      recordMalformedOutput("openrouter");
    }
    expect(isHealthy("openrouter")).toBe(false);
  });

  it("routes the parse-retry to a DIFFERENT provider", async () => {
    // Groq answers with unparseable JSON, so the retry must not land on Groq
    // again — previously it did, burning a second attempt on output that
    // could never be parsed.
    groqCreate.mockResolvedValue({ choices: [{ message: { content: "not json at all" } }] });
    const { hits } = trackingFetch((host) =>
      host === "gemini" ? jsonResponse({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }) : jsonResponse(openAiBody('{"ok":true}'))
    );

    const { generateParsed } = await import("@/lib/ai/client");
    const result = await generateParsed(
      "prompt",
      {},
      (c) => (c.trim().startsWith("{") ? (JSON.parse(c) as unknown) : null),
      Date.now() + 40_000
    );

    expect(result.ok).toBe(true);
    // The retry reached an HTTP provider rather than Groq a second time.
    expect(hits.length).toBeGreaterThan(0);
    // Groq answered exactly once: the first (malformed) attempt. Without
    // cooling it would have been asked again for output it cannot produce.
    expect(groqCreate).toHaveBeenCalledTimes(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe("bulk distribution", () => {
  it("keeps small jobs on the normal chain", async () => {
    const { shouldDistribute } = await import("@/lib/ai/distribution");
    const { BULK_CONFIG } = await import("@/lib/ai/config");
    expect(shouldDistribute(BULK_CONFIG.distributeThreshold - 1)).toBe(false);
  });

  it("keeps a large job on one model while the primary is healthy", async () => {
    // Voice consistency: a manual written by four different models reads
    // inconsistently, so we only fan out when it actually buys something.
    const { shouldDistribute, pickDistributedProvider } = await import("@/lib/ai/distribution");
    const { BULK_CONFIG } = await import("@/lib/ai/config");
    expect(BULK_CONFIG.preferSingleModelWhenHealthy).toBe(true);
    expect(shouldDistribute(12)).toBe(false);
    expect(pickDistributedProvider({ index: 0, total: 12 })).toBeUndefined();
  });

  it("fans out across healthy providers once the primary starts cooling", async () => {
    const { recordFailure } = await import("@/lib/ai/health");
    recordFailure("groq", "rate_limit", 10, { message: "tokens per day exhausted", retryAfterMs: null });

    const { shouldDistribute, pickDistributedProvider } = await import("@/lib/ai/distribution");
    expect(shouldDistribute(12)).toBe(true);

    const assigned = Array.from({ length: 12 }, (_, index) =>
      pickDistributedProvider({ index, total: 12 })
    );
    // Groq is cooling, so only the two remaining approved free providers share the work.
    expect(assigned).not.toContain("groq");
    expect(new Set(assigned)).toEqual(new Set(["gemini", "openrouter"]));
  });

  it("spreads round-robin so every healthy provider gets a fair share", async () => {
    const { recordFailure } = await import("@/lib/ai/health");
    recordFailure("groq", "rate_limit", 10, { message: "quota exceeded", retryAfterMs: null });

    const { pickDistributedProvider } = await import("@/lib/ai/distribution");
    const counts = new Map<string, number>();
    for (let index = 0; index < 12; index++) {
      const id = pickDistributedProvider({ index, total: 12 })!;
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    // 12 items over 2 healthy production providers => 6 each.
    for (const [, n] of counts) expect(n).toBe(6);
  });

  it("never distributes to an unconfigured provider", async () => {
    setKeys("GROQ_API_KEY", "NVIDIA_API_KEY", "OPENROUTER_API_KEY");
    const { recordFailure } = await import("@/lib/ai/health");
    recordFailure("groq", "rate_limit", 10, { message: "per day", retryAfterMs: null });

    const { pickDistributedProvider } = await import("@/lib/ai/distribution");
    const assigned = new Set(
      Array.from({ length: 8 }, (_, index) => pickDistributedProvider({ index, total: 12 }))
    );
    // Gemini has no key and NVIDIA is diagnostic-only, so there is no pool to distribute across.
    expect(assigned.has("gemini")).toBe(false);
    expect(assigned).toEqual(new Set([undefined]));
    expect(assigned.has("nvidia")).toBe(false);
  });

  it("is a no-op when only one healthy provider remains", async () => {
    setKeys("GROQ_API_KEY", "NVIDIA_API_KEY");
    const { recordFailure } = await import("@/lib/ai/health");
    recordFailure("groq", "rate_limit", 10, { message: "per day", retryAfterMs: null });

    const { pickDistributedProvider } = await import("@/lib/ai/distribution");
    // Nothing to spread across — the ordinary chain already sends everything
    // to the sole survivor, so pinning would add nothing.
    expect(pickDistributedProvider({ index: 0, total: 12 })).toBeUndefined();
  });

  it("a pinned provider still falls over for that one item", async () => {
    // The pin is a preference, not an override: one item's provider failing
    // must not fail the item, let alone the job.
    const { recordFailure } = await import("@/lib/ai/health");
    recordFailure("groq", "rate_limit", 10, { message: "per day", retryAfterMs: null });

    trackingFetch((host) =>
      host === "nvidia" ? jsonResponse({ error: "boom" }, 503) : jsonResponse(openAiBody(`from ${host}`))
    );
    const { generate } = await import("@/lib/ai/gateway");
    const result = await generate(baseRequest, { attempt: 1, preferProvider: "nvidia" });
    expect(result.ok).toBe(true);
    expect(result.providerId).not.toBe("nvidia");
  });

  it("respects the server concurrency cap", async () => {
    const { BULK_CONFIG } = await import("@/lib/ai/config");
    // The pool sits underneath the existing guards; it must never raise them.
    expect(BULK_CONFIG.concurrency).toBeLessThanOrEqual(3);
  });
});

// ─────────────────────────────────────────────────────────────────────────
describe("graceful all-providers-down state", () => {
  it("reports exhaustion instead of a raw provider error", async () => {
    const { recordFailure } = await import("@/lib/ai/health");
    for (const id of ["groq", "gemini", "openrouter"] as const) {
      recordFailure(id, "rate_limit", 10, { message: "tokens per day", retryAfterMs: null });
    }
    const { providerPoolExhausted } = await import("@/lib/ai/client");
    const status = providerPoolExhausted();
    expect(status.exhausted).toBe(true);
    expect(status.retryAfterMs).toBeGreaterThan(0);
  });

  it("renders a friendly 503 with a retry hint, never provider internals", async () => {
    const { recordFailure } = await import("@/lib/ai/health");
    for (const id of ["groq", "gemini", "openrouter"] as const) {
      recordFailure(id, "rate_limit", 10, { message: "tokens per day", retryAfterMs: null });
    }
    const { aiFailureResponse } = await import("@/lib/api-security");
    const response = aiFailureResponse(false, true);
    expect(response.status).toBe(503);
    expect(Number(response.headers.get("Retry-After"))).toBeGreaterThan(90);
    const body = (await response.json()) as { error: string };
    expect(body.error).toContain("temporarily unavailable");
    expect(body.error).toMatch(/try again/i);
    // No provider names, models, HTTP codes or upstream text leak to the user.
    for (const leak of ["groq", "gemini", "openrouter", "nvidia", "429", "tokens per day"]) {
      expect(body.error.toLowerCase()).not.toContain(leak);
    }
  });

  it("keeps the ordinary timeout and error responses unchanged", async () => {
    const { aiFailureResponse } = await import("@/lib/api-security");
    expect(aiFailureResponse(true).status).toBe(504);
    expect(aiFailureResponse(false).status).toBe(502);
  });

  it("does not advertise capacity retry for authentication-only failures", async () => {
    const { recordFailure } = await import("@/lib/ai/health");
    for (const id of ["groq", "gemini", "openrouter"] as const) {
      recordFailure(id, "auth", 10, { message: "permission denied" });
    }
    const { aiFailureResponse } = await import("@/lib/api-security");
    expect(aiFailureResponse(false, true).headers.get("Retry-After")).toBeNull();
  });

  it("does not misreport a final policy refusal as exhausted capacity", async () => {
    const { aiFailureResponse } = await import("@/lib/api-security");
    const response = aiFailureResponse(false, false, true);
    expect(response.status).toBe(502);
    const body = (await response.json()) as { error: string };
    expect(body.error).toContain("could not be completed");
    expect(body.error).not.toMatch(/temporarily unavailable|provider|policy/i);
  });

  it("exposes a pool status object for diagnostics", async () => {
    const { recordFailure } = await import("@/lib/ai/health");
    recordFailure("groq", "rate_limit", 10, { message: "per day", retryAfterMs: null });
    const { getPoolStatus } = await import("@/lib/ai/gateway");
    const status = getPoolStatus();
    const groq = status.providers.find((p) => p.id === "groq")!;
    expect(groq.status).toBe("cooling");
    expect(groq.cooldownUntil).toBeGreaterThan(Date.now());
    expect(status.soonestRecoveryMs).toBeGreaterThan(0);
    expect(JSON.stringify(status)).not.toContain("test-groq_api_key");
  });
});
