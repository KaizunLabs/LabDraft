import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { postWithRateLimitRetry } from "@/lib/api-client";

function jsonResponse(status: number, body: unknown = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

describe("postWithRateLimitRetry", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns the response immediately on success, no retry", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { ok: true }));
    const res = await postWithRateLimitRetry("/api/generate", { a: 1 }, new AbortController().signal);
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("passes method, JSON headers, and a stringified body", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200));
    await postWithRateLimitRetry("/api/generate", { subject: "Math" }, new AbortController().signal);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/generate");
    expect(init.method).toBe("POST");
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(init.body)).toEqual({ subject: "Math" });
  });

  it("retries a 429 after a real 10s backoff, then returns the success", async () => {
    vi.useFakeTimers();
    try {
      fetchMock
        .mockResolvedValueOnce(jsonResponse(429, { error: "rate limited" }))
        .mockResolvedValueOnce(jsonResponse(200, { ok: true }));
      const promise = postWithRateLimitRetry("/api/generate", {}, new AbortController().signal);
      // First attempt (429) has landed; the retry is waiting out the 10s
      // backoff slot. Nudging the clock just short of it must NOT retry yet.
      await vi.advanceTimersByTimeAsync(9_000);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1_500);
      const res = await promise;
      expect(res.status).toBe(200);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("gives up and returns the 429 after exhausting the backoff schedule", async () => {
    vi.useFakeTimers();
    try {
      fetchMock.mockResolvedValue(jsonResponse(429, { error: "rate limited" }));
      const promise = postWithRateLimitRetry("/api/generate", {}, new AbortController().signal);
      // Two backoff slots (10s, 20s) before the loop stops retrying.
      await vi.advanceTimersByTimeAsync(10_000);
      await vi.advanceTimersByTimeAsync(20_000);
      const res = await promise;
      expect(res.status).toBe(429);
      // Two backoff slots means three total attempts.
      expect(fetchMock).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not retry non-429 error statuses", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { error: "boom" }));
    const res = await postWithRateLimitRetry("/api/generate", {}, new AbortController().signal);
    expect(res.status).toBe(500);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("stops waiting and rejects once the signal aborts mid-backoff", async () => {
    const controller = new AbortController();
    fetchMock.mockResolvedValueOnce(jsonResponse(429));
    const promise = postWithRateLimitRetry("/api/generate", {}, controller.signal);
    setTimeout(() => controller.abort(), 50);
    await expect(promise).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
