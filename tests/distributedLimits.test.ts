import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("required distributed AI limits", () => {
  it("keeps the same guest practical bucket across days and rotates it at UTC month start", async () => {
    vi.stubEnv("AI_REQUIRE_DISTRIBUTED_LIMITS", "true");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://example.invalid");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
    const fetcher = vi.fn().mockImplementation(async () => Response.json([{ result: 0 }]));
    vi.stubGlobal("fetch", fetcher);
    vi.useFakeTimers();
    const { getQuotaCount, incrementQuota } = await import("@/lib/rate-limit-store");
    vi.setSystemTime(new Date("2026-12-30T23:59:00Z"));
    await incrementQuota("device:example:gen", 1, 2, "month");
    vi.setSystemTime(new Date("2026-12-31T00:00:00Z"));
    await getQuotaCount("device:example:gen", "month");
    vi.setSystemTime(new Date("2027-01-01T00:00:00Z"));
    await getQuotaCount("device:example:gen", "month");
    await getQuotaCount("device:example:cs");
    const commands = fetcher.mock.calls.map(([, init]) => JSON.parse(init.body)[0]);
    expect(commands[0].slice(2)).toEqual([1, "quota:device:example:gen:2026-12", 1, 2, 32 * 86_400_000]);
    expect(commands.slice(1)).toEqual([
      ["GET", "quota:device:example:gen:2026-12"],
      ["GET", "quota:device:example:gen:2027-01"],
      ["GET", "quota:device:example:cs:2027-01-01"]
    ]);
  });
  it("rejects requests when Redis is not configured", async () => {
    vi.stubEnv("AI_REQUIRE_DISTRIBUTED_LIMITS", "true");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    vi.stubEnv("KV_REST_API_URL", "");
    vi.stubEnv("KV_REST_API_TOKEN", "");
    const security = await import("@/lib/api-security");
    expect(await security.checkRateLimit("test-ip")).toMatchObject({ ok: false, status: 503 });
    expect(await security.acquireSpendAndConcurrency("test-ip")).toMatchObject({ ok: false, status: 503 });
    expect(await security.checkDuplicateRequest("test-ip", "body")).toMatchObject({ ok: false, status: 503 });
    const store = await import("@/lib/rate-limit-store");
    expect(await store.getQuotaCount("test-guest", "month")).toBeNull();
    expect(await store.incrementQuota("test-guest", 1, 2, "month")).toBeNull();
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

  it("releases only the acquired Redis lease and skips spend on a full slot pool", async () => {
    vi.stubEnv("AI_REQUIRE_DISTRIBUTED_LIMITS", "true");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://example.invalid");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json([{ result: 1 }]))
      .mockResolvedValueOnce(Response.json([{ result: 1 }, { result: 1 }]))
      .mockResolvedValueOnce(Response.json([{ result: 1 }]))
      .mockResolvedValueOnce(Response.json([{ result: 0 }]));
    vi.stubGlobal("fetch", fetcher);
    const { acquireSpendAndConcurrency } = await import("@/lib/api-security");
    const admitted = await acquireSpendAndConcurrency("test-ip");
    expect(admitted.ok).toBe(true);
    if (!admitted.ok) throw new Error("expected available admission");
    await admitted.release();
    const [[, , , key, , , , token]] = JSON.parse(fetcher.mock.calls[0][1].body);
    expect(JSON.parse(fetcher.mock.calls[2][1].body)).toEqual([["ZREM", key, token]]);
    expect(await acquireSpendAndConcurrency("test-ip")).toMatchObject({ ok: false, status: 429 });
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it("keeps URL/token pairs together when only half of an Upstash pair is supplied", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://incomplete.invalid");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    vi.stubEnv("KV_REST_API_URL", "https://kv.invalid/");
    vi.stubEnv("KV_REST_API_TOKEN", "test-token");
    const fetcher = vi.fn().mockResolvedValue(Response.json([{ result: "OK" }]));
    vi.stubGlobal("fetch", fetcher);
    const { checkDuplicateRequest } = await import("@/lib/api-security");
    expect(await checkDuplicateRequest("test-ip", "body")).toEqual({ ok: true });
    expect(fetcher.mock.calls[0][0]).toBe("https://kv.invalid/pipeline");
  });
});

it("counts the first request in the local rate-limit window", async () => {
  for (const variable of ["AI_REQUIRE_DISTRIBUTED_LIMITS", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN",
    "KV_REST_API_URL", "KV_REST_API_TOKEN"]) vi.stubEnv(variable, "");
  const { checkRateLimit } = await import("@/lib/api-security");
  for (let i = 0; i < 10; i++) {
    expect(await checkRateLimit("first-request-regression")).toEqual({ ok: true });
  }
  expect(await checkRateLimit("first-request-regression")).toMatchObject({ ok: false, status: 429 });
});
