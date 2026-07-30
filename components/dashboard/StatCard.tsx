import type { ReactNode } from "react";

/**
 * A single headline number — usage, remaining quota, saved count.
 *
 * Server Component (no "use client"): it renders once on the server and ships
 * no JavaScript. Every dashboard card follows the same rule, which is why the
 * route's client bundle stays near zero.
 *
 * `meter` renders a progress bar only when there is a finite limit to measure
 * against. Unlimited tiers get the word "Unlimited" rather than a bar at 0% or
 * 100%, both of which would read as a problem.
 */
export default function StatCard({
  label,
  value,
  hint,
  used,
  limit,
  accent
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  used?: number;
  limit?: number | null;
  accent?: boolean;
}) {
  const showMeter = typeof used === "number" && typeof limit === "number" && limit > 0;
  const pct = showMeter ? Math.min(100, Math.round((used! / limit!) * 100)) : 0;

  // Colour shifts as the allowance runs down, so "nearly out" is legible at a
  // glance rather than requiring the number to be read.
  const meterTone =
    pct >= 90 ? "bg-red-500" : pct >= 70 ? "bg-amber-500" : "bg-emerald-500";

  return (
    <div className={`card-ld p-5 ${accent ? "ring-1 ring-inset ring-current/10" : ""}`}>
      <p className="text-xs font-medium uppercase tracking-widest text-ld-text2">{label}</p>
      <p className="mt-2 text-3xl font-bold tabular-nums tracking-tight text-ld-text">{value}</p>

      {showMeter && (
        <div
          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-current/10"
          role="progressbar"
          aria-valuenow={used}
          aria-valuemin={0}
          aria-valuemax={limit!}
          aria-label={`${label}: ${used} of ${limit} used`}
        >
          <div className={`h-full rounded-full ${meterTone}`} style={{ width: `${pct}%` }} />
        </div>
      )}

      {hint && <p className="mt-2 text-xs leading-relaxed text-ld-text2">{hint}</p>}
    </div>
  );
}
