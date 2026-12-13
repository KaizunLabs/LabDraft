import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/guard", async (original) => ({ ...await original<typeof import("@/lib/auth/guard")>(), guard: vi.fn() }));
vi.mock("@/lib/auth/usage", async (original) => ({
  ...await original<typeof import("@/lib/auth/usage")>(),
  recordUsage: vi.fn().mockResolvedValue(undefined),
  getPracticalGenerationsThisMonth: vi.fn()
}));
vi.mock("@/lib/paddle-sandbox", () => ({ readAccountPdfPlan: vi.fn() }));
vi.mock("@/lib/ai/client", () => ({ generateParsed: vi.fn(), providerPoolExhausted: () => ({ exhausted: false, retryAfterMs: null, rateLimitRetryAfterMs: null }) }));

import { guard } from "@/lib/auth/guard";
import { getPracticalGenerationsThisMonth, recordUsage } from "@/lib/auth/usage";
import { prepareGenerationUsage } from "@/lib/auth/generation";
import { utcMonthRange, sumGenerations } from "@/lib/auth/usage-period";
import { generateParsed } from "@/lib/ai/client";
import { readAccountPdfPlan } from "@/lib/paddle-sandbox";
import { remainingGenerations, type Viewer } from "@/lib/auth/capabilities";

const viewer: Viewer = { userId: "11111111-1111-4111-8111-111111111111", tier: "student", emailVerified: true };
const subject = { key: `user:${viewer.userId}`, kind: "user" as const };
let requestId = 0;
function request(body: object = {}, signedIn = true) {
  return new Request("http://localhost/api/generate", { method: "POST", headers: {
    "content-type": "application/json", "x-real-ip": `192.0.2.${++requestId}`, ...(signedIn ? { cookie: "sb-test-auth-token=opaque" } : {})
  }, body: JSON.stringify(body) });
}
const input = { subject: "Linux", language: "Bash", environment: "linux", practicalNumber: 1, aim: "Create a directory locally", sections: ["aim", "output"] };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(readAccountPdfPlan).mockResolvedValue("free");
  vi.mocked(getPracticalGenerationsThisMonth).mockResolvedValue(0);
  vi.mocked(guard).mockResolvedValue({ ok: true, viewer, subject, usage: { generations: 7, codeStudioRuns: 2 } });
  vi.mocked(generateParsed).mockImplementation(async (_prompt, _opts, parse) => {
    const result = parse(JSON.stringify({ aim: "Create a directory locally", steps: [{ command: "mkdir notes", observation: "" }] }));
    return result ? { ok: true, data: result } : { ok: false, timedOut: false };
  });
});

describe("successful logical generation accounting", () => {
  it("records once even if completion is called twice", async () => {
    const usage = await prepareGenerationUsage(request());
    expect(usage.denial).toBeNull();
    await Promise.all([usage.complete(), usage.complete()]);
    expect(recordUsage).toHaveBeenCalledExactlyOnceWith(viewer, subject, { generations: 1 });
  });
  it("uses the separate Code Studio counter", async () => {
    const usage = await prepareGenerationUsage(request(), true);
    await usage.complete();
    expect(recordUsage).toHaveBeenCalledExactlyOnceWith(viewer, subject, { codeStudioRuns: 1 });
  });
  it("denies exhausted quota before generation", async () => {
    vi.mocked(getPracticalGenerationsThisMonth).mockResolvedValue(5);
    const usage = await prepareGenerationUsage(request());
    expect(usage.denial?.status).toBe(429);
    expect(remainingGenerations(viewer, 2)).toBe(3);
    expect(recordUsage).not.toHaveBeenCalled();
  });
  it("resolves the account plan on the server and applies its selected limit before AI work", async () => {
    vi.mocked(readAccountPdfPlan).mockResolvedValue("plus");
    vi.mocked(getPracticalGenerationsThisMonth).mockResolvedValue(15);
    expect((await prepareGenerationUsage(request({ plan: "max" }))).denial?.status).toBe(429);
    expect(vi.mocked(readAccountPdfPlan)).toHaveBeenCalledWith(viewer.userId);
    expect((await prepareGenerationUsage(request(), true)).denial).toBeNull();
  });
  it("leaves guest generation without cloud accounting", async () => {
    const usage = await prepareGenerationUsage(request({}, false));
    await usage.complete();
    expect(guard).not.toHaveBeenCalled();
    expect(recordUsage).not.toHaveBeenCalled();
  });
  it("counts each successful bulk item, not rejected or failed requests", async () => {
    const { POST } = await import("@/app/api/generate/route");
    for (let i = 1; i <= 5; i++) expect((await POST(request({ ...input, practicalNumber: i }))).status).toBe(200);
    expect(recordUsage).toHaveBeenCalledTimes(5);
    expect((await POST(request({ subject: "" }))).status).toBe(400);
    vi.mocked(generateParsed).mockResolvedValueOnce({ ok: false, timedOut: false, exhausted: true });
    expect((await POST(request(input))).status).toBe(503);
    expect(recordUsage).toHaveBeenCalledTimes(5);
  });
});

describe("monthly usage", () => {
  it("uses a UTC calendar month across local time and year boundaries", () => {
    expect(utcMonthRange(new Date("2026-09-01T00:30:00+05:30"))).toEqual({ start: "2026-08-01", end: "2026-09-01" });
    expect(utcMonthRange(new Date("2026-12-31T23:59:59Z"))).toEqual({ start: "2026-12-01", end: "2027-01-01" });
    expect(sumGenerations([{ generations: 3 }, { generations: 7 }, { generations: 0 }])).toBe(10);
  });
});
