import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/session", () => ({ getOptionalUser: vi.fn().mockResolvedValue(null) }));
vi.mock("@/lib/supabase/admin", () => ({ isAdminClientConfigured: vi.fn() }));
vi.mock("@/lib/auth/viewer", () => ({ getUsageToday: vi.fn() }));
vi.mock("@/lib/paddle-sandbox", () => ({ readAccountPdfPlan: vi.fn() }));

import { createClient } from "@/lib/supabase/server";
import { isAdminClientConfigured } from "@/lib/supabase/admin";
import { getUsageToday } from "@/lib/auth/viewer";
import { getDashboardSummary } from "@/lib/dashboard/summary";
import { readAccountPdfPlan } from "@/lib/paddle-sandbox";
import type { Viewer } from "@/lib/auth/capabilities";

const viewer: Viewer = { userId: "11111111-1111-4111-8111-111111111111", tier: "student", emailVerified: true };
type Response = { data?: unknown; count?: number; error?: { code: string } };
let responses: Response[];
let queries: ReturnType<typeof query>[];
function query(response: Response) {
  const chain = {
    select: vi.fn(), eq: vi.fn(), is: vi.fn(), gte: vi.fn(), lt: vi.fn(), order: vi.fn(), limit: vi.fn(), maybeSingle: vi.fn(),
    then: Promise.resolve(response).then.bind(Promise.resolve(response))
  };
  for (const method of [chain.select, chain.eq, chain.is, chain.gte, chain.lt, chain.order, chain.limit, chain.maybeSingle]) method.mockReturnValue(chain);
  return chain;
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-09-30T12:00:00Z"));
  responses = [
    { data: [{ generations: 3 }, { generations: 7 }] },
    { data: {} }, { count: 1 }, { count: 1 },
    { data: [{ id: "saved", title: "Recent saved work" }] },
    { data: [{ id: "saved", is_favorite: true }] }, { data: [] }
  ];
  queries = [];
  vi.mocked(createClient).mockReturnValue({ from: () => {
    const chain = query(responses[queries.length]);
    queries.push(chain);
    return chain;
  } } as unknown as ReturnType<typeof createClient>);
  vi.mocked(isAdminClientConfigured).mockReturnValue(true);
  vi.mocked(getUsageToday).mockResolvedValue({ generations: 7, codeStudioRuns: 2 });
  vi.mocked(readAccountPdfPlan).mockResolvedValue("free");
});
afterEach(() => vi.useRealTimers());

describe("dashboard summary account history", () => {
  it("sums only the owner's UTC month and reads recent/favourite summaries", async () => {
    const summary = await getDashboardSummary(viewer);
    expect(queries[0].eq).toHaveBeenCalledWith("user_id", viewer.userId);
    expect(queries[0].gte).toHaveBeenCalledWith("usage_date", "2026-09-01");
    expect(queries[0].lt).toHaveBeenCalledWith("usage_date", "2026-10-01");
    expect(summary.generationsThisMonth).toBe(10);
    expect(summary.quota.generationsRemaining).toBe(0);
    expect(summary.counts).toEqual({ saved: 1, favorites: 1 });
    expect(summary.recent[0].title).toBe("Recent saved work");
    expect(summary.favorites[0].is_favorite).toBe(true);
    expect(queries[4].limit).toHaveBeenCalledWith(5);
    expect(queries[5].eq).toHaveBeenCalledWith("is_favorite", true);
  });
  it("shows the verified paid allowance and keeps Code Studio separate", async () => {
    vi.mocked(readAccountPdfPlan).mockResolvedValue("max");
    const summary = await getDashboardSummary(viewer);
    expect(summary.quota).toMatchObject({ generationsLimit: 60, generationsRemaining: 50, codeStudioLimit: 100 });
  });
  it("does not present a missing writer as accurate zero usage", async () => {
    vi.mocked(isAdminClientConfigured).mockReturnValue(false);
    const summary = await getDashboardSummary(viewer);
    expect(summary.usageAvailable).toBe(false);
    expect(summary.generationsThisMonth).toBeNull();
    expect(summary.degraded).toBe(true);
    expect(summary.counts.saved).toBe(1);
  });
  it("handles returned query errors without inventing a monthly zero", async () => {
    responses[0] = { error: { code: "network_error" } };
    const summary = await getDashboardSummary(viewer);
    expect(summary.generationsThisMonth).toBeNull();
    expect(summary.degraded).toBe(true);
  });
  it("marks unreadable daily usage unavailable", async () => {
    vi.mocked(getUsageToday).mockImplementation(async (_viewer, onError) => {
      onError?.();
      return { generations: 0, codeStudioRuns: 0 };
    });
    const summary = await getDashboardSummary(viewer);
    expect(summary.usageAvailable).toBe(false);
    expect(summary.generationsThisMonth).toBeNull();
  });
});
