"use client";

export type PracticalStep = "mode" | "count" | "details" | "generate" | "export";

const STEPS: { key: PracticalStep; label: string }[] = [
  { key: "mode", label: "Mode" },
  { key: "count", label: "Single/Multiple" },
  { key: "details", label: "Details" },
  { key: "generate", label: "Generate" },
  { key: "export", label: "Export" }
];

/**
 * Visual "where am I" breadcrumb shown across every screen of the generator
 * flow (Mode -> Single/Multiple -> Details -> Generate -> Export), so
 * there's one consistent anchor instead of only the scattered "Start over"/
 * "Change input method" text links (which stay, as fallback actions).
 */
export default function PracticalStepper({ current }: { current: PracticalStep }) {
  const currentIndex = STEPS.findIndex((s) => s.key === current);

  return (
    <nav
      aria-label="Generator progress"
      className="mx-auto mb-6 flex max-w-2xl flex-wrap items-center justify-center gap-x-1 gap-y-2 text-xs sm:text-sm"
    >
      {STEPS.map((step, i) => {
        const isCurrent = i === currentIndex;
        const isDone = i < currentIndex;
        return (
          <div key={step.key} className="flex items-center gap-1 sm:gap-2">
            <span
              className={`rounded-full px-2.5 py-1 font-medium transition-colors ${
                isCurrent
                  ? "bg-ld-accent text-ld-bg"
                  : isDone
                    ? "text-ld-accent"
                    : "text-ld-muted"
              }`}
              aria-current={isCurrent ? "step" : undefined}
            >
              {step.label}
            </span>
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
