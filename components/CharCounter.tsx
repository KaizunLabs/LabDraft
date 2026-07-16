"use client";

/**
 * Live "used / max" indicator for capped text inputs. Quiet until the value
 * gets close to the cap (≥80%), then warns so users see the limit coming
 * instead of hitting a server-side "Invalid input" after a round trip.
 */
export default function CharCounter({ value, max }: { value: string; max: number }) {
  const used = value.length;
  const nearLimit = used >= max * 0.8;
  return (
    <span
      aria-live="polite"
      className={`text-xs tabular-nums ${
        used >= max ? "font-semibold text-ld-accent" : nearLimit ? "text-ld-accent" : "text-ld-muted"
      }`}
    >
      {used}/{max}
    </span>
  );
}
