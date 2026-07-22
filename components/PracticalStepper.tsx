"use client";

export type PracticalStep = "mode" | "count" | "details" | "generate" | "export";

const STEPS: { key: PracticalStep; label: string }[] = [
  { key: "mode", label: "Mode" },
  { key: "count", label: "Single/Multiple" },
  { key: "details", label: "Details" },
  { key: "generate", label: "Generate" },
  { key: "export", label: "Export" }
];

/** Steps that correspond to an actual earlier screen a user can jump back
 *  to. "details"/"generate"/"export" are just status labels for where you
 *  are within the current single/bulk page — there's no separate screen to
 *  navigate to for those, so they never become clickable. */
const NAVIGABLE_STEPS = new Set<PracticalStep>(["mode", "count"]);

/**
 * Visual "where am I" breadcrumb shown across every screen of the generator
 * flow (Mode -> Single/Multiple -> Details -> Generate -> Export), so
 * there's one consistent anchor instead of only the scattered "Start over"/
 * "Change input method" text links (which stay, as fallback actions).
 * Completed, navigable steps (Mode / Single-Multiple) are clickable and jump
 * straight back to that screen via onNavigate.
 */
export default function PracticalStepper({
  current,
  onNavigate
}: {
  current: PracticalStep;
  onNavigate?: (step: PracticalStep) => void;
}) {
  const currentIndex = STEPS.findIndex((s) => s.key === current);

  return (
    <nav
      aria-label="Generator progress"
      className="mx-auto mb-6 flex max-w-2xl flex-wrap items-center justify-center gap-x-1 gap-y-2 text-xs sm:text-sm"
    >
      {STEPS.map((step, i) => {
        const isCurrent = i === currentIndex;
        const isDone = i < currentIndex;
        const isClickable = isDone && onNavigate && NAVIGABLE_STEPS.has(step.key);
        const pillClassName = `rounded-full px-2.5 py-1 font-medium transition-colors ${
          isCurrent
            ? "bg-ld-accent text-ld-bg"
            : isDone
              ? "text-ld-accent"
              : "text-ld-muted"
        } ${isClickable ? "cursor-pointer hover:bg-ld-accent/10" : ""}`;

        return (
          <div key={step.key} className="flex items-center gap-1 sm:gap-2">
            {isClickable ? (
              <button
                type="button"
                onClick={() => onNavigate!(step.key)}
                className={pillClassName}
                aria-label={`Back to ${step.label}`}
              >
                {step.label}
              </button>
            ) : (
              <span className={pillClassName} aria-current={isCurrent ? "step" : undefined}>
                {step.label}
              </span>
            )}
            {i < STEPS.length - 1 ? (
              <span className="text-ld-muted" aria-hidden>
                →
              </span>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}
