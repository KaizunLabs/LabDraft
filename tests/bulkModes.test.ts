import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The Accurate/Fast request-level intent, on top of the existing env-level
 * defaults. Exercises the real registry, health tracker and distribution
 * module — only the transports are absent, since none of these paths call one.
 */

const ALL_KEYS = ["GROQ_API_KEY", "GEMINI_API_KEY", "OPENROUTER_API_KEY", "NVIDIA_API_KEY"] as const;

function setKeys(...enabled: (typeof ALL_KEYS)[number][]) {
  for (const key of ALL_KEYS) delete process.env[key];
  for (const key of enabled) process.env[key] = `test-${key.toLowerCase()}`;
}

beforeEach(async () => {
  const { resetHealth } = await import("@/lib/ai/health");
  resetHealth();
  setKeys(...ALL_KEYS);
  vi.restoreAllMocks();
});

describe("fast mode: fan out on SIZE, independent of primary health", () => {
  it("distributes at the threshold even while the primary is perfectly healthy", async () => {
    const { shouldDistribute } = await import("@/lib/ai/distribution");
    const { BULK_CONFIG } = await import("@/lib/ai/config");
    const { isHealthy } = await import("@/lib/ai/health");

    expect(isHealthy("groq")).toBe(true);
    // This is the whole point of Fast: health is not consulted.
    expect(shouldDistribute(BULK_CONFIG.distributeThreshold, "default", "fast")).toBe(true);
  });

  it("still leaves small jobs alone — size is the trigger, not the mode", async () => {
    const { shouldDistribute } = await import("@/lib/ai/distribution");
    const { BULK_CONFIG } = await import("@/lib/ai/config");
    expect(shouldDistribute(BULK_CONFIG.distributeThreshold - 1, "default", "fast")).toBe(false);
  });

  it("spreads a fast job across every healthy provider", async () => {
    const { pickDistributedProvider } = await import("@/lib/ai/distribution");
    const assigned = Array.from({ length: 12 }, (_, index) =>
      pickDistributedProvider({ index, total: 12, mode: "fast" })
    );
    // Only the three production-approved free providers share the job.
    expect(new Set(assigned)).toEqual(new Set(["groq", "gemini", "openrouter"]));
    expect(assigned).toContain("groq");
    expect(assigned).not.toContain("nvidia");
  });
});

describe("accurate mode: single voice unless the primary dies", () => {
  it("does not distribute while the primary is healthy", async () => {
    const { shouldDistribute, pickDistributedProvider } = await import("@/lib/ai/distribution");
    expect(shouldDistribute(20, "default", "accurate")).toBe(false);
    expect(pickDistributedProvider({ index: 0, total: 20, mode: "accurate" })).toBeUndefined();
  });

  it("fans out as a genuine last resort once the primary is down", async () => {
    const { recordFailure } = await import("@/lib/ai/health");
    recordFailure("groq", "rate_limit", 10, { message: "tokens per day", retryAfterMs: null });

    const { shouldDistribute } = await import("@/lib/ai/distribution");
    expect(shouldDistribute(12, "default", "accurate")).toBe(true);
  });

  it("outranks an operator default of PREFER_SINGLE_MODEL_WHEN_HEALTHY=false", async () => {
    // The env flag is the operator-level default; the user's per-job choice
    // wins for that job. Verified through the module's own resolution rather
    // than by re-reading the flag, since BULK_CONFIG is frozen at import.
    vi.resetModules();
    process.env.PREFER_SINGLE_MODEL_WHEN_HEALTHY = "false";
    const { shouldDistribute } = await import("@/lib/ai/distribution");
    const { resetHealth } = await import("@/lib/ai/health");
    resetHealth();

    // Env alone would distribute...
    expect(shouldDistribute(12, "default", undefined)).toBe(true);
    // ...but an explicit Accurate job stays single-voice anyway.
    expect(shouldDistribute(12, "default", "accurate")).toBe(false);

    delete process.env.PREFER_SINGLE_MODEL_WHEN_HEALTHY;
    vi.resetModules();
  });
});

describe("no mode supplied: byte-for-byte the previous behaviour", () => {
  it("keeps a large healthy job on one model, as before", async () => {
    const { shouldDistribute, pickDistributedProvider } = await import("@/lib/ai/distribution");
    expect(shouldDistribute(12)).toBe(false);
    expect(pickDistributedProvider({ index: 0, total: 12 })).toBeUndefined();
  });

  it("keeps a single practical on the plain chain", async () => {
    const { pickDistributedProvider } = await import("@/lib/ai/distribution");
    // Single generation sends no bulk context at all — Groq-only, unchanged.
    expect(pickDistributedProvider(undefined)).toBeUndefined();
    expect(pickDistributedProvider({ index: 0, total: 1, mode: "fast" })).toBeUndefined();
  });
});

describe("reassignment shifts the provider slot", () => {
  it("sends a retried fast chunk to a different provider than its first try", async () => {
    const { pickDistributedProvider } = await import("@/lib/ai/distribution");
    const first = pickDistributedProvider({ index: 4, total: 12, mode: "fast", attempt: 0 });
    const second = pickDistributedProvider({ index: 4, total: 12, mode: "fast", attempt: 1 });
    const third = pickDistributedProvider({ index: 4, total: 12, mode: "fast", attempt: 2 });

    expect(first).toBeDefined();
    expect(second).not.toBe(first);
    expect(third).not.toBe(second);
  });

  it("gives an accurate-mode retry a different starting provider too", async () => {
    // Accurate declines to distribute, but a practical the chain already
    // refused must not be handed straight back to the same head of chain.
    const { pickDistributedProvider, pickReassignedProvider } = await import("@/lib/ai/distribution");

    expect(pickDistributedProvider({ index: 3, total: 20, mode: "accurate", attempt: 1 })).toBeUndefined();
    const reassigned = pickReassignedProvider({ index: 3, total: 20, mode: "accurate", attempt: 1 });
    expect(reassigned).toBeDefined();
    expect(reassigned).not.toBe("groq");
  });

  it("leaves a first attempt on the plain priority chain", async () => {
    const { pickReassignedProvider } = await import("@/lib/ai/distribution");
    expect(pickReassignedProvider({ index: 3, total: 20, mode: "accurate", attempt: 0 })).toBeUndefined();
  });

  it("never assigns a chunk to a cooling provider", async () => {
    const { recordFailure } = await import("@/lib/ai/health");
    recordFailure("groq", "rate_limit", 10, { message: "tokens per day", retryAfterMs: null });

    const { pickDistributedProvider } = await import("@/lib/ai/distribution");
    const assigned = Array.from({ length: 12 }, (_, index) =>
      pickDistributedProvider({ index, total: 12, mode: "fast", attempt: 1 })
    );
    expect(assigned).not.toContain("groq");
  });
});

describe("request validation carries the intent", () => {
  const base = {
    subject: "Web Technologies",
    practicalNumber: 3,
    aim: "Build a landing page",
    language: "Python",
    sections: ["aim", "code"]
  };

  it("accepts a valid mode and reassignment attempt", async () => {
    const { validateGenerateInput } = await import("@/lib/api-security");
    const result = validateGenerateInput({
      ...base,
      bulkIndex: 4,
      bulkTotal: 12,
      bulkMode: "fast",
      bulkAttempt: 1
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.bulk).toEqual({ index: 4, total: 12, mode: "fast", attempt: 1 });
  });

  it("ignores a bogus mode rather than rejecting the generation", async () => {
    const { validateGenerateInput } = await import("@/lib/api-security");
    const result = validateGenerateInput({
      ...base,
      bulkIndex: 0,
      bulkTotal: 12,
      bulkMode: "turbo"
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // Falls back to the env default — routing is a performance concern, and
    // refusing an otherwise-valid generation over it would be user-hostile.
    expect(result.data.bulk?.mode).toBeUndefined();
  });

  it("clamps a hostile reassignment count to the runner's own budget", async () => {
    const { validateGenerateInput } = await import("@/lib/api-security");
    const { MAX_CHUNK_REASSIGNMENTS } = await import("@/lib/bulk-limits");
    const result = validateGenerateInput({
      ...base,
      bulkIndex: 0,
      bulkTotal: 12,
      bulkAttempt: 9999
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.bulk?.attempt).toBe(MAX_CHUNK_REASSIGNMENTS);
  });
});

describe("practical numbering is enforced, not assumed", () => {
  it("rejects duplicate practical numbers before a run starts", async () => {
    const { validateBulkNumbering } = await import("@/lib/validation");
    const error = validateBulkNumbering([
      { number: 1 },
      { number: 1 },
      { number: 2 }
    ]);
    // Not a cosmetic ordering issue: screenshotSlotKey/figureSlotKey derive a
    // slot from `${practicalNumber}:${index}`, so two practicals sharing a
    // number share screenshot and figure slots — the second silently displays
    // and EXPORTS the first one's image.
    expect(error).toBeDefined();
    expect(error).toContain("1");
    expect(error).toMatch(/screenshots and figures/i);
  });

  it("rejects a blank number input, which arrives as 0", async () => {
    const { validateBulkNumbering } = await import("@/lib/validation");
    // `Number("") === 0`, which the server refuses with a generic
    // "Invalid input provided." — the user would never learn why.
    expect(validateBulkNumbering([{ number: 0 }])).toBeDefined();
  });

  it("rejects non-integer and out-of-range numbers", async () => {
    const { validateBulkNumbering } = await import("@/lib/validation");
    expect(validateBulkNumbering([{ number: 1.5 }])).toBeDefined();
    expect(validateBulkNumbering([{ number: 101 }])).toBeDefined();
    expect(validateBulkNumbering([{ number: Number.NaN }])).toBeDefined();
  });

  it("accepts a valid, unique, unordered list", async () => {
    const { validateBulkNumbering } = await import("@/lib/validation");
    expect(validateBulkNumbering([{ number: 3 }, { number: 1 }, { number: 2 }])).toBeUndefined();
    expect(validateBulkNumbering([])).toBeUndefined();
  });
});
