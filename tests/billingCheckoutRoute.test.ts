import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/guard", async (original) => ({ ...await original<typeof import("@/lib/auth/guard")>(), guard: vi.fn() }));
vi.mock("@/lib/api-security", async (original) => ({
  ...await original<typeof import("@/lib/api-security")>(),
  checkRateLimit: vi.fn().mockResolvedValue({ ok: true }),
  checkDuplicateRequest: vi.fn().mockResolvedValue({ ok: true })
}));
vi.mock("@/lib/paddle-sandbox", async (original) => ({
  ...await original<typeof import("@/lib/paddle-sandbox")>(),
  billingCheckoutConfig: vi.fn(),
  createSandboxCheckout: vi.fn(),
  readAccountPdfPlan: vi.fn()
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/paddle-live-checkout", () => ({ openLivePaddleCheckout: vi.fn() }));

import { POST } from "@/app/api/billing/checkout/route";
import { guard } from "@/lib/auth/guard";
import { openLivePaddleCheckout } from "@/lib/paddle-live-checkout";
import { billingCheckoutConfig, createSandboxCheckout, readAccountPdfPlan } from "@/lib/paddle-sandbox";
import { createClient } from "@/lib/supabase/server";

const userId = "11111111-1111-4111-8111-111111111111";
const checkoutUrl = new URL("https://labdraft.in/checkout");
const query = {
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  neq: vi.fn().mockReturnThis(),
  limit: vi.fn().mockReturnThis(),
  abortSignal: vi.fn().mockReturnThis(),
  maybeSingle: vi.fn()
};

function request() {
  return new Request("https://labdraft.in/api/billing/checkout", {
    method: "POST",
    headers: { origin: "https://labdraft.in", "content-type": "application/json" },
    body: JSON.stringify({ plan: "plus" })
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("PADDLE_BILLING_MODE", "live");
  vi.stubEnv("PADDLE_LIVE_TEST_USER_ID", "");
  vi.mocked(guard).mockResolvedValue({
    ok: true, viewer: { userId, tier: "student", emailVerified: true },
    subject: { kind: "user", key: `user:${userId}` }, usage: { generations: 0, codeStudioRuns: 0 }
  });
  vi.mocked(billingCheckoutConfig).mockReturnValue({
    live: true, secret: "fixture", apiKey: "pdl_live_apikey_fixture", hostedCheckout: checkoutUrl,
    prices: { plus: "pri_" + "a".repeat(26), pro: "pri_" + "b".repeat(26), max: "pri_" + "c".repeat(26) }
  });
  vi.mocked(readAccountPdfPlan).mockResolvedValue("free");
  vi.mocked(createSandboxCheckout).mockResolvedValue(checkoutUrl);
  vi.mocked(openLivePaddleCheckout).mockResolvedValue({ state: "ready", url: checkoutUrl });
  vi.mocked(createClient).mockResolvedValue({ from: vi.fn().mockReturnValue(query) } as unknown as Awaited<ReturnType<typeof createClient>>);
});

afterEach(() => vi.unstubAllEnvs());

describe("starting live checkout", () => {
  it("blocks other accounts during a private live test", async () => {
    vi.stubEnv("PADDLE_LIVE_TEST_USER_ID", "22222222-2222-4222-8222-222222222222");
    expect((await POST(request())).status).toBe(404);
    expect(openLivePaddleCheckout).not.toHaveBeenCalled();
  });
  it("requires cancellation of an existing live subscription even when its allowance has reverted to Free", async () => {
    query.maybeSingle.mockResolvedValue({ data: { id: "existing" }, error: null });

    expect((await POST(request())).status).toBe(409);
    expect(query.eq).toHaveBeenCalledWith("user_id", userId);
    expect(query.eq).toHaveBeenCalledWith("provider", "paddle_live");
    expect(query.neq).toHaveBeenCalledWith("status", "canceled");
    expect(openLivePaddleCheckout).not.toHaveBeenCalled();
  });

  it("does not start live checkout when existing subscriptions cannot be checked", async () => {
    query.maybeSingle.mockResolvedValue({ data: null, error: { message: "Unavailable" } });

    expect((await POST(request())).status).toBe(503);
    expect(openLivePaddleCheckout).not.toHaveBeenCalled();
  });

  it("allows checkout for a Free account with no unclosed live subscriptions", async () => {
    query.maybeSingle.mockResolvedValue({ data: null, error: null });

    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ url: checkoutUrl.href });
    expect(openLivePaddleCheckout).toHaveBeenCalledTimes(1);
    expect(createSandboxCheckout).not.toHaveBeenCalled();
  });

  it("does not send a second checkout URL while another payment is pending", async () => {
    query.maybeSingle.mockResolvedValue({ data: null, error: null });
    vi.mocked(openLivePaddleCheckout).mockResolvedValue({ state: "pending" });

    const response = await POST(request());
    expect(response.status).toBe(409);
    const payload = await response.json();
    expect(payload.code).toBe("checkout_pending");
    expect(payload).not.toHaveProperty("url");
  });

  it("keeps the Sandbox checkout flow independent", async () => {
    vi.stubEnv("PADDLE_BILLING_MODE", "sandbox");

    expect((await POST(request())).status).toBe(200);
    expect(createClient).not.toHaveBeenCalled();
    expect(createSandboxCheckout).toHaveBeenCalledTimes(1);
  });
});
