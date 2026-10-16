import { describe, expect, it } from "vitest";
import { assessLaunchReadiness } from "@/lib/launch-readiness";

describe("high-traffic launch readiness", () => {
  it("flags missing shared controls without revealing credential values", () => {
    const checks = assessLaunchReadiness({ GROQ_API_KEY: "secret-groq" });
    expect(checks.find((check) => check.name === "Shared AI limits")?.status).toBe("blocker");
    expect(checks.find((check) => check.name === "Outage behavior")?.status).toBe("blocker");
    expect(checks.find((check) => check.name === "AI provider failover")?.status).toBe("blocker");
    expect(JSON.stringify(checks)).not.toContain("secret-groq");
  });

  it("recognizes configured shared limits while retaining operator review gates", () => {
    const checks = assessLaunchReadiness({
      UPSTASH_REDIS_REST_URL: "https://example.invalid",
      UPSTASH_REDIS_REST_TOKEN: "secret-token",
      AI_REQUIRE_DISTRIBUTED_LIMITS: "true",
      DEVICE_ID_SECRET: "a".repeat(32),
      GROQ_API_KEY: "secret-groq",
      GEMINI_API_KEY: "secret-gemini"
    });
    expect(checks.find((check) => check.name === "Shared AI limits")?.status).toBe("pass");
    expect(checks.find((check) => check.name === "Outage behavior")?.status).toBe("pass");
    expect(checks.find((check) => check.name === "Guest identity")?.status).toBe("pass");
    expect(checks.find((check) => check.name === "Advertising")?.status).toBe("review");
    expect(JSON.stringify(checks)).not.toMatch(/secret-token|secret-groq|secret-gemini/);
  });

  it("blocks paid routing and invalid spend budgets", () => {
    const checks = assessLaunchReadiness({
      AI_ALLOW_PAID_MODELS: "true",
      AI_DAILY_REQUEST_BUDGET: "-2"
    });
    expect(checks.find((check) => check.name === "Free-only routing")?.status).toBe("blocker");
    expect(checks.find((check) => check.name === "Daily AI budget")?.status).toBe("blocker");
  });
});
