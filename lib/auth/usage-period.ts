import type { SupabaseClient } from "@supabase/supabase-js";

export function utcMonthRange(now = new Date()) {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  return {
    start: new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10),
    end: new Date(Date.UTC(year, month + 1, 1)).toISOString().slice(0, 10)
  };
}

export function sumGenerations(rows: readonly { generations: number }[]): number {
  return rows.reduce((sum, row) => sum + (Number.isFinite(row.generations) ? Math.max(0, row.generations) : 0), 0);
}
export function monthlyGenerationQuery(client: SupabaseClient, userId: string) {
  const { start, end } = utcMonthRange();
  return client.from("usage_counters").select("generations")
    .eq("user_id", userId).gte("usage_date", start).lt("usage_date", end);
}
