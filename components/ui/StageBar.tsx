import type { PracticalStep } from "@/components/PracticalStepper";
import { STAGES, STAGE_INDEX } from "@/components/ui/stage-map";

/**
 * MODE → DETAILS → GENERATE → EXPORT, as a filling hairline.
 *
 * The reference's own note is "a hairline, not five pills": four equal columns,
 * each a mono label over a 1.5px rule, sage for reached steps and faint border
 * for the rest, so progress reads as a line filling rather than a row of
 * badges.
 *
 * This replaces PracticalStepper's presentation but reuses its state — it
 * takes the same `PracticalStep` union, so a page's existing `appStep` value
 * feeds straight in and no step logic is duplicated here. The five-to-four
 * mapping lives in stage-map.ts (and is tested there).
 *
 * Server Component: everything derives from the `current` prop.
 */
export default function StageBar({
  current,
  className = ""
}: {
  current: PracticalStep;
  className?: string;
}) {
  const currentIndex = STAGE_INDEX[current] ?? 0;

  return (
    <nav aria-label="Generator progress" className={className}>
      <ol className="flex list-none items-stretch gap-0 p-0">
        {STAGES.map((stage, i) => {
          const reached = i <= currentIndex;
          const isCurrent = i === currentIndex;

          return (
            <li key={stage.id} className="min-w-0 flex-1">
              <span
                aria-current={isCurrent ? "step" : undefined}
                className={`block truncate pb-2 font-mono text-ld10 uppercase tracking-ldEyebrow ${
                  isCurrent
                    ? "text-ld-text"
                    : reached
                      ? "text-ld-accent"
                      : "text-ld-rdFaint"
                }`}
              >
                {stage.label}
              </span>
              <span
                aria-hidden="true"
                className={`block h-0.5 w-full ${reached ? "bg-ld-accent" : "bg-ld-border"}`}
              />
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
