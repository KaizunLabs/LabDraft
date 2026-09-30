import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/guard", async (original) => ({ ...await original<typeof import("@/lib/auth/guard")>(), guard: vi.fn() }));
vi.mock("@/lib/auth/usage", () => ({ recordUsage: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/auth/audit", () => ({ auditContextFromRequest: () => ({}), recordAuditEventAsync: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/practicals/repository", () => ({ savePractical: vi.fn(), listPracticals: vi.fn() }));

import { guard } from "@/lib/auth/guard";
import { recordUsage } from "@/lib/auth/usage";
import { recordAuditEventAsync } from "@/lib/auth/audit";
import { savePractical } from "@/lib/practicals/repository";
import { POST } from "@/app/api/v1/practicals/route";

const userId = "11111111-1111-4111-8111-111111111111";
const id = "22222222-2222-4222-8222-222222222222";
const input = { id, labType: "programming", title: "Local shell workflow", subject: "Linux", language: "Bash", prompt: "Inspect a local file", generatedResult: { aim: "Inspect a local file" } };
function request() {
  return new Request("http://localhost/api/v1/practicals", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) });
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(guard).mockResolvedValue({ ok: true, viewer: { userId, tier: "student", emailVerified: true }, subject: { kind: "user", key: `user:${userId}` }, usage: { generations: 0, codeStudioRuns: 0 } });
});
describe("explicit save bookkeeping", () => {
  it("records only the initial insert, never a duplicate retry", async () => {
    vi.mocked(savePractical)
      .mockResolvedValueOnce({ id, lineage_id: id, version_number: 1, newlyCreated: true })
      .mockResolvedValueOnce({ id, lineage_id: id, version_number: 1, newlyCreated: false });
    expect((await POST(request())).status).toBe(201);
    expect((await POST(request())).status).toBe(200);
    expect(recordUsage).toHaveBeenCalledTimes(1);
    expect(recordAuditEventAsync).toHaveBeenCalledTimes(1);
    expect(recordUsage).toHaveBeenCalledWith(expect.objectContaining({ userId }), expect.any(Object), { saves: 1 });
  });
  it("denies guest cloud writes", async () => {
    vi.mocked(guard).mockResolvedValue({ ok: false, status: 401, error: "Sign in required", code: "requires_account" });
    expect((await POST(request())).status).toBe(401);
    expect(savePractical).not.toHaveBeenCalled();
    expect(recordUsage).not.toHaveBeenCalled();
  });
});
