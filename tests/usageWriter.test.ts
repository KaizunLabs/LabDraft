import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(), isAdminClientConfigured: vi.fn() }));
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { recordUsage } from "@/lib/auth/usage";
import type { Viewer } from "@/lib/auth/capabilities";

const viewer: Viewer = { tier: "student", userId: "11111111-1111-4111-8111-111111111111", emailVerified: true };
const subject = { key: `user:${viewer.userId}`, kind: "user" as const };
const abortSignal = vi.fn();
const rpc = vi.fn(() => ({ abortSignal }));
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(isAdminClientConfigured).mockReturnValue(true);
  vi.mocked(createAdminClient).mockReturnValue({ rpc } as unknown as ReturnType<typeof createAdminClient>);
  abortSignal.mockResolvedValue({ error: null });
});

describe("bounded usage writer", () => {
  it("awaits the atomic increment and passes only server-derived ownership", async () => {
    await recordUsage(viewer, subject, { generations: 1 });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("increment_usage", { p_user_id: viewer.userId,
      p_generations: 1, p_code_studio_runs: 0, p_exports_pdf: 0, p_exports_docx: 0, p_saves: 0 });
    expect(abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal));
  });
  it("reports returned database errors without exposing upstream details", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    abortSignal.mockResolvedValue({ error: { code: "42501", message: "PRIVATE_PROVIDER_DETAIL" } });
    await recordUsage(viewer, subject, { generations: 1 });
    expect(log).toHaveBeenCalledWith("[LabDraft Usage] increment failed:", "42501");
    expect(JSON.stringify(log.mock.calls)).not.toContain("PRIVATE_PROVIDER_DETAIL");
    log.mockRestore();
  });
  it("does not discard a successful result when accounting is unconfigured", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(isAdminClientConfigured).mockReturnValue(false);
    await expect(recordUsage(viewer, subject, { generations: 1 })).resolves.toBeUndefined();
    expect(rpc).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(expect.stringContaining("server usage credential is not configured"));
    log.mockRestore();
  });
});
