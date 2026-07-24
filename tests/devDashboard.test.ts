import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { recordAttempt, resetMetrics, snapshotMetrics } from "@/lib/ai/metrics";
import { DEV_TOKEN_HEADER, isAuthorizedDevRequest, isDevDashboardEnabled } from "@/lib/dev-auth";

/**
 * The developer dashboard's two safety properties:
 *   1. It does not exist unless a token is configured, and a wrong token is
 *      indistinguishable from that state.
 *   2. Nothing it can display could contain a prompt or an API key.
 */

const TOKEN = "0123456789abcdef0123456789abcdef";

function request(token?: string): Request {
  return new Request("https://labdraft.in/api/dev/metrics", {
    headers: token ? { [DEV_TOKEN_HEADER]: token } : {}
  });
}

describe("dashboard access", () => {
  const original = process.env.DEV_DASHBOARD_TOKEN;

  afterEach(() => {
    if (original === undefined) delete process.env.DEV_DASHBOARD_TOKEN;
    else process.env.DEV_DASHBOARD_TOKEN = original;
  });

  it("is disabled when no token is configured", () => {
    delete process.env.DEV_DASHBOARD_TOKEN;
    expect(isDevDashboardEnabled()).toBe(false);
    expect(isAuthorizedDevRequest(request(TOKEN))).toBe(false);
  });

  it("treats a too-short token as unset rather than accepting it", () => {
    process.env.DEV_DASHBOARD_TOKEN = "short";
    expect(isDevDashboardEnabled()).toBe(false);
    expect(isAuthorizedDevRequest(request("short"))).toBe(false);
  });

  it("authorizes only an exact match once configured", () => {
    process.env.DEV_DASHBOARD_TOKEN = TOKEN;
    expect(isDevDashboardEnabled()).toBe(true);
    expect(isAuthorizedDevRequest(request(TOKEN))).toBe(true);
    expect(isAuthorizedDevRequest(request(`${TOKEN}x`))).toBe(false);
    expect(isAuthorizedDevRequest(request(TOKEN.slice(0, -1)))).toBe(false);
    expect(isAuthorizedDevRequest(request())).toBe(false);
  });

  it("tolerates surrounding whitespace from a pasted token", () => {
    process.env.DEV_DASHBOARD_TOKEN = TOKEN;
    expect(isAuthorizedDevRequest(request(`  ${TOKEN}  `))).toBe(true);
  });
});

describe("metrics", () => {
  beforeEach(() => resetMetrics());

  const ok = {
    requestId: "abc123",
    task: "programming-lab" as const,
    providerId: "groq" as const,
    model: "llama-3.3-70b-versatile",
    latencyMs: 800,
    status: "ok" as const,
    fallbackCount: 0,
    attempt: 1,
    tokens: 1200
  };

  it("aggregates today's counters", () => {
    recordAttempt(ok);
    recordAttempt({ ...ok, latencyMs: 1200, tokens: 800 });
    const today = snapshotMetrics().today;
    expect(today.requests).toBe(2);
    expect(today.tokens).toBe(2000);
    expect(today.averageGenerationMs).toBe(1000);
    expect(today.errors).toBe(0);
  });

  it("counts a failover and a retry separately", () => {
    recordAttempt({ ...ok, status: "error", failureKind: "rate_limit", message: "429 slow down" });
    recordAttempt({ ...ok, providerId: "gemini", fallbackCount: 1, attempt: 2 });
    const today = snapshotMetrics().today;
    expect(today.fallbacks).toBe(1);
    expect(today.retries).toBe(1);
    expect(today.errors).toBe(1);
  });

  it("derives per-provider rates and usage share", () => {
    recordAttempt(ok);
    recordAttempt({ ...ok, status: "error", failureKind: "timeout", message: "timed out" });
    recordAttempt({ ...ok, providerId: "nvidia" });

    const providers = snapshotMetrics().providers;
    const groq = providers.find((p) => p.id === "groq")!;
    const nvidia = providers.find((p) => p.id === "nvidia")!;
    const idle = providers.find((p) => p.id === "openrouter")!;

    expect(groq.successRate).toBeCloseTo(0.5);
    expect(groq.failureRate).toBeCloseTo(0.5);
    expect(groq.lastError?.kind).toBe("timeout");
    expect(groq.usageShare).toBeCloseTo(0.5);
    expect(nvidia.usageShare).toBeCloseTo(0.5);
    // A provider that has served nothing reports no rate rather than 0%.
    expect(idle.successRate).toBeNull();
    expect(idle.usageShare).toBe(0);
  });

  it("keeps the recent feed newest-first and bounded", () => {
    for (let i = 0; i < 60; i++) recordAttempt({ ...ok, requestId: `r${i}` });
    const recent = snapshotMetrics().recent;
    expect(recent.length).toBeLessThanOrEqual(40);
    expect(recent[0].requestId).toBe("r59");
  });

  it("redacts key-shaped text out of a stored provider error", () => {
    recordAttempt({
      ...ok,
      status: "error",
      failureKind: "auth",
      message: "invalid api key sk-abcdefghijklmnopqrstuvwxyz0123456789 supplied"
    });
    const message = snapshotMetrics().providers.find((p) => p.id === "groq")!.lastError!.message;
    expect(message).not.toContain("sk-abcdefghijklmnopqrstuvwxyz0123456789");
  });

  it("never stores prompt text — the record type has nowhere to put it", () => {
    recordAttempt(ok);
    const serialized = JSON.stringify(snapshotMetrics());
    expect(serialized).not.toContain("prompt");
  });
});
