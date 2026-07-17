import { describe, expect, it, vi } from "vitest";
import { friendlyFetchErrorMessage } from "@/lib/api-client";
import { withTimeout } from "@/lib/utils";

describe("friendlyFetchErrorMessage", () => {
  it("classifies an AbortError as a timeout message", () => {
    const err = new DOMException("aborted", "AbortError");
    expect(friendlyFetchErrorMessage(err, "fallback")).toBe("Request timed out. Please try again.");
  });

  it("classifies a bare TypeError (fetch's own network-failure shape) as a network message", () => {
    const err = new TypeError("Failed to fetch");
    expect(friendlyFetchErrorMessage(err, "fallback")).toBe(
      "Network error. Please check your internet connection and try again."
    );
  });

  it("never surfaces the raw browser message for a network failure", () => {
    const err = new TypeError("Failed to fetch");
    expect(friendlyFetchErrorMessage(err, "fallback")).not.toContain("Failed to fetch");
  });

  it("passes through a real Error's own message unchanged (e.g. from readApiResponse)", () => {
    const err = new Error("Service is at capacity for today. Please try again tomorrow.");
    expect(friendlyFetchErrorMessage(err, "fallback")).toBe(
      "Service is at capacity for today. Please try again tomorrow."
    );
  });

  it("falls back for a non-Error thrown value", () => {
    expect(friendlyFetchErrorMessage("some string", "fallback message")).toBe("fallback message");
    expect(friendlyFetchErrorMessage(undefined, "fallback message")).toBe("fallback message");
  });
});

describe("withTimeout", () => {
  it("aborts when the timeout elapses, even if the caller signal never fires", async () => {
    vi.useFakeTimers();
    const caller = new AbortController();
    const combined = withTimeout(caller.signal, 1000);
    expect(combined.aborted).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(combined.aborted).toBe(true);
    vi.useRealTimers();
  });

  it("aborts immediately when the caller signal is already aborted", () => {
    const caller = new AbortController();
    caller.abort();
    const combined = withTimeout(caller.signal, 60_000);
    expect(combined.aborted).toBe(true);
  });

  it("aborts when the caller signal fires before the timeout", () => {
    vi.useFakeTimers();
    const caller = new AbortController();
    const combined = withTimeout(caller.signal, 60_000);
    expect(combined.aborted).toBe(false);
    caller.abort();
    expect(combined.aborted).toBe(true);
    vi.useRealTimers();
  });

  it("does not abort before either the caller signal or the timeout fires", () => {
    vi.useFakeTimers();
    const caller = new AbortController();
    const combined = withTimeout(caller.signal, 5000);
    vi.advanceTimersByTime(4999);
    expect(combined.aborted).toBe(false);
    vi.useRealTimers();
  });
});
