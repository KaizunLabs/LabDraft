import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("required distributed AI limits", () => {
  it("rejects requests when Redis is not configured", async () => {
    vi.stubEnv("AI_REQUIRE_DISTRIBUTED_LIMITS", "true");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    vi.stubEnv("KV_REST_API_URL", "");
    vi.stubEnv("KV_REST_API_TOKEN", "");
    const security = await import("@/lib/api-security");
    expect(await security.checkRateLimit("test-ip")).toMatchObject({ ok: false, status: 503 });
    expect(await security.acquireSpendAndConcurrency("test-ip")).toMatchObject({ ok: false, status: 503 });
  });

  it("rejects HTTP-200 Redis responses with command errors", async () => {
    vi.stubEnv("AI_REQUIRE_DISTRIBUTED_LIMITS", "true");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://example.invalid");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json([
      { result: 1 }, { result: 1 }, { error: "command failed" }, { result: 1 }
    ])));
    const { checkRateLimit } = await import("@/lib/api-security");
    expect(await checkRateLimit("test-ip")).toMatchObject({ ok: false, status: 503 });
  });

  it("allows requests when Redis returns valid distributed counts", async () => {
    vi.stubEnv("AI_REQUIRE_DISTRIBUTED_LIMITS", "true");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://example.invalid");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json([
      { result: 1 }, { result: 1 }, { result: 1 }, { result: 1 }
    ])));
    const { checkRateLimit } = await import("@/lib/api-security");
    expect(await checkRateLimit("test-ip")).toEqual({ ok: true });
  });
});
