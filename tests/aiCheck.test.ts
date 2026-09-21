import { describe, expect, it } from "vitest";
import { checkProvider } from "@/lib/ai/check";
import type { AiProvider } from "@/lib/ai/types";

function fakeProvider(generate: AiProvider["generate"], configured = true): AiProvider {
  return {
    id: "groq",
    displayName: "Groq",
    priority: 1,
    model: "openai/gpt-oss-120b",
    isConfigured: () => configured,
    supportsJSON: () => true,
    supportsStreaming: () => true,
    supportsImages: () => false,
    getModelInfo: () => ({
      provider: "groq",
      displayName: "Groq",
      model: "openai/gpt-oss-120b",
      maxTokens: 32768,
      supportsJSON: true,
      supportsStreaming: true,
      supportsImages: false,
      recommendedTasks: ["programming-lab"]
    }),
    healthCheck: async () => ({ healthy: true, latencyMs: 1 }),
    generate
  };
}

describe("sanitized ai:check reports", () => {
  it("never copies a provider error body or credential into output", async () => {
    const secret = "unit-test-secret-sentinel";
    const report = await checkProvider(
      fakeProvider(async () => ({
        ok: false,
        failure: { kind: "auth", status: 401, message: `Authorization: Bearer ${secret}` }
      }))
    );
    const serialized = JSON.stringify(report);
    expect(serialized).not.toContain(secret);
    expect(serialized).not.toContain("Authorization");
    expect(report.failureType).toBe("invalid_authentication");
    expect(report.error).toBe("authentication rejected");
  });

  it("reports a successful structured generation without returning its content", async () => {
    const report = await checkProvider(fakeProvider(async () => ({ ok: true, content: '{"ok":true}' })));
    expect(report).toMatchObject({
      configured: true,
      productionEnabled: true,
      freeProductionApproved: true,
      reachable: true,
      success: true,
      failureType: "successful_generation",
      error: null
    });
    expect(JSON.stringify(report)).not.toContain('"content"');
  });

  it("classifies HTTP 410 as a retired model", async () => {
    const report = await checkProvider(
      fakeProvider(async () => ({
        ok: false,
        failure: { kind: "unavailable", status: 410, message: "endpoint gone" }
      }))
    );
    expect(report.failureType).toBe("retired_model");
  });
});
