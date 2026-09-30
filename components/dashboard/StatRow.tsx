import Eyebrow from "@/components/ui/Eyebrow";

/**
 * The dashboard's responsive stat row.
 *
 * The reference separates these with hairline rules rather than boxing each
 * one, so the row reads as a single band of figures instead of competing
 * cards. Dividers are drawn as left borders on every item except the first,
 * which keeps them out of the outer edges automatically.
 *
 * Server Component — every value is already resolved by the page.
 *
 * Mobile: two columns rather than four, and the vertical rules are dropped
 * below sm. Four hairline-separated columns on a phone gives each figure about
 * eight characters of width, which is not enough for "Unlimited".
 */
export type Stat = {
  label: string;
  value: string | number;
  /** Small print under the figure — quota context, reset time, counts. */
  hint?: string;
  /** Renders the figure in the accent. Use for at most one stat. */
  accent?: boolean;
};

export default function StatRow({ stats }: { stats: readonly Stat[] }) {
  return (
    <dl className={`grid grid-cols-2 gap-y-6 border-y border-ld-border py-6 ${stats.length > 4 ? "sm:grid-cols-3 lg:grid-cols-5 lg:gap-y-0" : "sm:grid-cols-4 sm:gap-y-0"}`}>
      {stats.map((stat, i) => (
        <div
          key={stat.label}
          className={`min-w-0 px-0 sm:px-5 ${
            i > 0 ? "sm:border-l sm:border-ld-border" : ""
          } ${i === 0 ? "sm:pl-0" : ""}`}
        >
          <dt>
            <Eyebrow as="span" className="block truncate">
              {stat.label}
            </Eyebrow>
          </dt>
          <dd
            className={`mt-2 font-display text-2xl font-bold tabular-nums ${
              stat.accent ? "text-ld-accent" : "text-ld-text"
            }`}
          >
            {stat.value}
          </dd>
          {stat.hint && (
            <p className="mt-1 truncate text-ld11 text-ld-rdFaint" title={stat.hint}>
              {stat.hint}
            </p>
          )}
        </div>
      ))}
    </dl>
  );
}
