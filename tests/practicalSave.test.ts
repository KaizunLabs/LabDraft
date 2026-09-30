import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { savePractical } from "@/lib/practicals/repository";
import { validateSaveInput } from "@/lib/practicals/validation";

const id = "11111111-1111-4111-8111-111111111111";
const userId = "22222222-2222-4222-8222-222222222222";
const validated = validateSaveInput({ id, labType: "programming", title: "Linux files", generatedResult: { aim: "List local files" } });
if (!validated.ok) throw new Error("Invalid fixture");
const input = validated.data;

function client(reads: { data: object | null; error: null }[], write: { data: object | null; error: null | { code: string } }) {
  const query = {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), insert: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn(), single: vi.fn().mockResolvedValue(write)
  };
  for (const read of reads) query.maybeSingle.mockResolvedValueOnce(read);
  const from = vi.fn().mockReturnValue(query);
  return { supabase: { from } as unknown as SupabaseClient, query };
}

describe("idempotent explicit saves", () => {
  it("validates a UUID and refuses arbitrary identifiers", () => {
    expect(input.id).toBe(id);
    expect(validateSaveInput({ ...input, id: "foreign-id-or-query" }).ok).toBe(false);
  });
  it("inserts one owned record with the provided stable identity", async () => {
    const { supabase, query } = client([{ data: null, error: null }], { data: { id }, error: null });
    expect(await savePractical(supabase, userId, input)).toEqual({ id, newlyCreated: true });
    expect(query.insert).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id, user_id: userId, generated_result: input.generatedResult }));
  });
  it("returns the same owner record without another write on retry", async () => {
    const { supabase, query } = client([{ data: { id, title: "Original" }, error: null }], { data: null, error: null });
    expect(await savePractical(supabase, userId, input)).toEqual({ id, title: "Original", newlyCreated: false });
    expect(query.insert).not.toHaveBeenCalled();
    expect(query.eq).toHaveBeenCalledWith("user_id", userId);
  });
  it("handles a concurrent duplicate using another owner-filtered read", async () => {
    const { supabase, query } = client([{ data: null, error: null }, { data: { id }, error: null }], { data: null, error: { code: "23505" } });
    expect(await savePractical(supabase, userId, input)).toEqual({ id, newlyCreated: false });
    expect(query.insert).toHaveBeenCalledTimes(1);
    expect(query.eq.mock.calls.filter(([key]) => key === "user_id")).toEqual([["user_id", userId], ["user_id", userId]]);
  });
  it("never discloses a conflicting foreign record", async () => {
    const { supabase } = client([{ data: null, error: null }, { data: null, error: null }], { data: null, error: { code: "23505" } });
    await expect(savePractical(supabase, userId, input)).rejects.toEqual({ code: "23505" });
  });
});
