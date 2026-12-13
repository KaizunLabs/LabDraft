import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/paddle-sandbox", async (original) => ({
  ...await original<typeof import("@/lib/paddle-sandbox")>(),
  createSandboxCheckout: vi.fn()
}));

import { openLivePaddleCheckout } from "@/lib/paddle-live-checkout";
import { createSandboxCheckout, paddleCheckoutUrl } from "@/lib/paddle-sandbox";
import { createAdminClient } from "@/lib/supabase/admin";

const userId = "11111111-1111-4111-8111-111111111111";
const firstId = "txn_" + "a".repeat(26);
const secondId = "txn_" + "b".repeat(26);
const config = {
  live: true as const, secret: "fixture", apiKey: "pdl_live_apikey_fixture",
  prices: { plus: "pri_" + "a".repeat(26), pro: "pri_" + "b".repeat(26), max: "pri_" + "c".repeat(26) },
  hostedCheckout: new URL("https://labdraft.in/checkout")
};
const link = (id: string) => paddleCheckoutUrl(config.hostedCheckout, id, undefined, true);

const finish = (data: unknown) => ({ abortSignal: () => ({ maybeSingle: async () => ({ data, error: null }) }) });
const deleteCheckout = vi.fn().mockReturnValue({
  eq: () => ({ eq: () => ({ abortSignal: async () => ({ error: null }) }) })
});
const upsert = vi.fn();

function mockStorage(existing: { plan: string; transaction_id: string } | null, subscription: { status: string } | null = null) {
  vi.mocked(createAdminClient).mockReturnValue({
    from: (table: string) => table === "subscriptions"
      ? { select: () => ({ eq: () => ({ eq: () => ({ eq: () => finish(subscription) }) }) }) }
      : { select: () => ({ eq: () => finish(existing) }), upsert, delete: deleteCheckout }
  } as unknown as ReturnType<typeof createAdminClient>);
}

beforeEach(() => {
  vi.resetAllMocks();
  deleteCheckout.mockReturnValue({
    eq: () => ({ eq: () => ({ abortSignal: async () => ({ error: null }) }) })
  });
  upsert.mockImplementation((row: { transaction_id: string }) => ({ select: () => finish(row) }));
  vi.mocked(createSandboxCheckout).mockResolvedValue(link(secondId));
});

afterEach(() => vi.unstubAllGlobals());

describe("publishing a live Paddle checkout", () => {
  it("returns exactly one payable link when independent requests create two drafts", async () => {
    mockStorage(null);
    vi.mocked(createSandboxCheckout)
      .mockResolvedValueOnce(link(firstId));
    upsert.mockImplementationOnce((row: { transaction_id: string }) => ({ select: () => finish(row) }));
    upsert.mockImplementationOnce(() => ({ select: () => finish(null) }));

    const result = await Promise.all([
      openLivePaddleCheckout(config, "plus", userId),
      openLivePaddleCheckout(config, "max", userId)
    ]);
    expect(result).toEqual([{ state: "ready", url: link(firstId) }, { state: "pending" }]);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: userId, transaction_id: secondId }),
      { onConflict: "user_id", ignoreDuplicates: true }
    );
  });

  it("reopens the same draft on the website checkout page", async () => {
    mockStorage({ plan: "plus", transaction_id: firstId });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ data: { id: firstId, status: "draft" } })));

    await expect(openLivePaddleCheckout(config, "plus", userId)).resolves.toEqual({ state: "ready", url: link(firstId) });
    expect(createSandboxCheckout).not.toHaveBeenCalled();
  });

  it("switches plans only after Paddle confirms the old draft was canceled", async () => {
    mockStorage({ plan: "plus", transaction_id: firstId });
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ data: { id: firstId, status: "ready" } }))
      .mockResolvedValueOnce(Response.json({ data: { id: firstId, status: "canceled" } }));
    vi.stubGlobal("fetch", fetcher);

    expect((await openLivePaddleCheckout(config, "max", userId)).state).toBe("ready");
    expect(fetcher).toHaveBeenLastCalledWith(`https://api.paddle.com/transactions/${firstId}`, expect.objectContaining({
      method: "PATCH", body: JSON.stringify({ status: "canceled" })
    }));
    expect(deleteCheckout).toHaveBeenCalledTimes(1);
    expect(createSandboxCheckout).toHaveBeenCalledTimes(1);
  });

  it("waits for a paid transaction to reconcile to a canceled subscription before offering a new checkout", async () => {
    const receipt = () => Response.json({ data: { id: firstId, status: "completed", subscription_id: "sub_" + "a".repeat(26) } });
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => receipt()));
    mockStorage({ plan: "plus", transaction_id: firstId });

    await expect(openLivePaddleCheckout(config, "max", userId)).resolves.toEqual({ state: "pending" });
    expect(createSandboxCheckout).not.toHaveBeenCalled();

    mockStorage({ plan: "plus", transaction_id: firstId }, { status: "canceled" });
    expect((await openLivePaddleCheckout(config, "max", userId)).state).toBe("ready");
  });
});
