import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createClient, from, select, limit } = vi.hoisted(() => ({
  createClient: vi.fn(),
  from: vi.fn(),
  select: vi.fn(),
  limit: vi.fn()
}));

vi.mock("@/lib/supabase/server", () => ({ createClient }));

import { GET } from "@/app/api/cron/supabase-health/route";

const SECRET = "cron-secret-for-tests-0123456789";

function request(authorization?: string): Request {
  return new Request("https://labdraft.in/api/cron/supabase-health", {
    headers: authorization ? { authorization } : {}
  });
}

describe.sequential("GET /api/cron/supabase-health", () => {
  const originalSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CRON_SECRET = SECRET;
    createClient.mockReturnValue({ from });
    from.mockReturnValue({ select });
    select.mockReturnValue({ limit });
    limit.mockResolvedValue({ data: [{ id: "computer-science" }], error: null });
  });

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = originalSecret;
    vi.restoreAllMocks();
  });

  it("returns 401 without a configured secret", async () => {
    delete process.env.CRON_SECRET;

    const response = await GET(request(`Bearer ${SECRET}`));

    expect(response.status).toBe(401);
    expect(createClient).not.toHaveBeenCalled();
  });

  it("returns 401 for a missing or incorrect Bearer credential", async () => {
    const missing = await GET(request());
    const incorrect = await GET(request("Bearer incorrect-secret-value"));

    expect(missing.status).toBe(401);
    expect(incorrect.status).toBe(401);
    expect(createClient).not.toHaveBeenCalled();
  });

  it("treats a too-short configured secret as disabled", async () => {
    process.env.CRON_SECRET = "too-short";

    const response = await GET(request("Bearer too-short"));

    expect(response.status).toBe(401);
    expect(createClient).not.toHaveBeenCalled();
  });

  it("performs one minimal read and returns 200 for Vercel's Bearer credential", async () => {
    const response = await GET(request(`Bearer ${SECRET}`));

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store, max-age=0");
    expect(await response.json()).toEqual({ ok: true });
    expect(from).toHaveBeenCalledOnce();
    expect(from).toHaveBeenCalledWith("subject_branches");
    expect(select).toHaveBeenCalledOnce();
    expect(select).toHaveBeenCalledWith("id");
    expect(limit).toHaveBeenCalledOnce();
    expect(limit).toHaveBeenCalledWith(1);
  });

  it("returns a sanitized 503 when Supabase rejects the read", async () => {
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    limit.mockResolvedValue({
      data: null,
      error: { message: "sensitive upstream detail", code: "XX000" }
    });

    const response = await GET(request(`Bearer ${SECRET}`));
    const body = JSON.stringify(await response.json());

    expect(response.status).toBe(503);
    expect(body).toBe('{"error":"Database health check failed"}');
    expect(body).not.toContain("sensitive upstream detail");
    expect(errorLog).toHaveBeenCalledWith("[LabDraft Cron] Supabase database health read failed.");
  });

  it("returns a sanitized 503 when the Supabase client cannot be created", async () => {
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    createClient.mockImplementation(() => {
      throw new Error("sensitive configuration detail");
    });

    const response = await GET(request(`Bearer ${SECRET}`));
    const body = JSON.stringify(await response.json());

    expect(response.status).toBe(503);
    expect(body).toBe('{"error":"Database health check failed"}');
    expect(body).not.toContain("sensitive configuration detail");
    expect(errorLog).toHaveBeenCalledWith(
      "[LabDraft Cron] Supabase database health request could not be completed."
    );
  });
});
